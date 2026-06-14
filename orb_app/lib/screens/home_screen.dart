// ── Home Screen – Fixed window, animated panel ──────────────────────────────
//
// The window stays at a fixed size. Only the dark panel inside animates
// between small (orb-only) and large (chat) sizes. No window resize = no jank.

import 'dart:async';
import 'dart:convert';
import 'dart:ui';
import 'package:flutter/material.dart';
import 'package:window_manager/window_manager.dart';
import '../models/message.dart';
import '../services/chat_service.dart';
import '../services/settings_service.dart';
import '../widgets/animated_orb.dart';

class HomeScreen extends StatefulWidget {
  const HomeScreen({super.key});

  @override
  State<HomeScreen> createState() => _HomeScreenState();
}

class _HomeScreenState extends State<HomeScreen> with TickerProviderStateMixin {
  bool _chatOpen = false;
  OrbState _orbState = OrbState.idle;

  final ChatService _chat = ChatService();
  final List<ChatMessage> _messages = [];
  final ScrollController _scroll = ScrollController();
  final TextEditingController _textCtrl = TextEditingController();
  final FocusNode _focusNode = FocusNode();
  bool _isStreaming = false;
  int? _streamIdx;

  // Single animation controller drives everything
  late AnimationController _anim;

  @override
  void initState() {
    super.initState();
    _anim = AnimationController(
      vsync: this,
      duration: const Duration(milliseconds: 600),
    );
  }

  @override
  void dispose() {
    _anim.dispose();
    _scroll.dispose();
    _textCtrl.dispose();
    _focusNode.dispose();
    super.dispose();
  }

  // ── Window Resizing Helpers (To avoid blocking desktop clicks when collapsed) ────
  Future<void> _expandWindow() async {
    final bounds = await windowManager.getBounds();
    const newW = 420.0;
    const newH = 440.0;
    final newX = bounds.right - newW;
    final newY = bounds.bottom - newH;
    await windowManager.setBounds(
      Rect.fromLTWH(newX, newY, newW, newH),
      animate: false,
    );
  }

  Future<void> _collapseWindow() async {
    final bounds = await windowManager.getBounds();
    const newW = 212.0;
    const newH = 172.0;
    final newX = bounds.right - newW;
    final newY = bounds.bottom - newH;
    await windowManager.setBounds(
      Rect.fromLTWH(newX, newY, newW, newH),
      animate: false,
    );
  }

  // ── Toggle ──────────────────────────────────────────────────────────
  void _toggle() async {
    if (_anim.isAnimating) return;

    if (_chatOpen) {
      // 1. Smoothly collapse the panel layout first
      await _anim.reverse();
      
      // 2. Let the final collapsed frame render completely before physical resize
      await Future.delayed(const Duration(milliseconds: 50));
      await _collapseWindow();
      
      if (mounted) {
        setState(() => _chatOpen = false);
      }
    } else {
      // 1. Physically expand the window first
      await _expandWindow();
      
      // 2. Let the OS window manager and Flutter layout settle to avoid frame mismatch jank
      await Future.delayed(const Duration(milliseconds: 80));
      
      if (mounted) {
        setState(() => _chatOpen = true);
        _anim.forward();
      }
      
      if (mounted) {
        _focusNode.requestFocus();
      }
    }
  }

  // ── Send ────────────────────────────────────────────────────────────
  Future<void> _send() async {
    final text = _textCtrl.text.trim();
    if (text.isEmpty || _isStreaming) return;

    _textCtrl.clear();
    setState(() {
      _messages.add(ChatMessage.user(text));
      _streamIdx = null; // Reset until first text token arrives
      _isStreaming = true;
      _orbState = OrbState.thinking;
    });
    _scrollDown();

    try {
      final apiMsgs = _messages
          .where((m) => m.role != 'system' && m.content.isNotEmpty)
          .map((m) => ChatMessage(role: m.role, content: m.content))
          .toList();

      bool firstText = true;
      await for (final rawChunk in _chat.streamChat(apiMsgs)) {
        if (!mounted) return;

        final Map<String, dynamic> data = jsonDecode(rawChunk);

        if (data.containsKey('error') && data['error'] != null) {
          final errorType = data['error_type'] as String? ?? 'unknown';
          setState(() {
            _messages.add(ChatMessage(
              role: 'error',
              content: data['error'] as String,
              toolName: errorType, // reuse toolName field to carry error_type
            ));
            _orbState = OrbState.idle;
          });
          _scrollDown();
          return;
        }

        final String event = data['event'] as String? ?? '';

        if (event == 'tool_call') {
          setState(() {
            _messages.add(ChatMessage(
              role: 'tool_call',
              content: '',
              toolName: data['name'],
              toolArgs: data['arguments'],
            ));
            _orbState = OrbState.thinking;
          });
          _scrollDown();
        } else if (event == 'tool_result') {
          final String name = data['name'] as String? ?? '';
          final lastCallIdx = _messages.lastIndexWhere(
              (m) => m.role == 'tool_call' && m.toolName == name);
          if (lastCallIdx != -1) {
            setState(() {
              _messages[lastCallIdx] = ChatMessage(
                role: 'tool_result',
                content: data['result'] ?? '',
                toolName: name,
                toolArgs: _messages[lastCallIdx].toolArgs,
                toolResult: data['result'] ?? '',
              );
              _orbState = OrbState.idle;
            });
            _scrollDown();
          }
        } else {
          // Standard text response token
          final token = data['token'] as String? ?? '';
          if (token.isNotEmpty) {
            if (firstText) {
              firstText = false;
              setState(() {
                _messages.add(ChatMessage.assistant(''));
                _streamIdx = _messages.length - 1;
                _orbState = OrbState.speaking;
              });
            }
            setState(() {
              if (_streamIdx != null) {
                _messages[_streamIdx!].content += token;
              }
            });
            _scrollDown();
          }
        }
      }
    } catch (e) {
      if (mounted) {
        setState(() => _messages.add(ChatMessage.system('⚠ $e')));
        _scrollDown();
      }
    } finally {
      if (mounted) {
        setState(() {
          _isStreaming = false;
          _streamIdx = null;
          _orbState = OrbState.idle;
        });
        _focusNode.requestFocus();
        _scrollDown();
      }
    }
  }

  void _scrollDown() {
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (_scroll.hasClients) {
        _scroll.animateTo(
          _scroll.position.maxScrollExtent,
          duration: const Duration(milliseconds: 150),
          curve: Curves.easeOut,
        );
      }
    });
  }

  // ── Settings Dialog ─────────────────────────────────────────────────────
  Future<void> _showSettingsDialog() async {
    final s = SettingsService.instance;
    final urlCtrl   = TextEditingController(text: s.backendUrl);
    final keyCtrl   = TextEditingController(text: s.geminiApiKey);
    bool  keyVisible = false;
    String? urlError;

    await showDialog(
      context: context,
      barrierColor: Colors.black.withValues(alpha: 0.6),
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setDlg) => Dialog(
          backgroundColor: Colors.transparent,
          child: Container(
            width: 360,
            decoration: BoxDecoration(
              color: const Color(0xFF12141C),
              borderRadius: BorderRadius.circular(20),
              border: Border.all(
                color: Colors.white.withValues(alpha: 0.08),
                width: 0.8,
              ),
              boxShadow: [
                BoxShadow(
                  color: Colors.black.withValues(alpha: 0.6),
                  blurRadius: 40,
                  spreadRadius: 4,
                ),
              ],
            ),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                // ── Header ──────────────────────────────────────────
                Container(
                  padding: const EdgeInsets.fromLTRB(20, 18, 12, 16),
                  decoration: BoxDecoration(
                    border: Border(
                      bottom: BorderSide(
                        color: Colors.white.withValues(alpha: 0.06),
                        width: 0.8,
                      ),
                    ),
                  ),
                  child: Row(
                    children: [
                      Container(
                        width: 32,
                        height: 32,
                        decoration: BoxDecoration(
                          shape: BoxShape.circle,
                          gradient: const LinearGradient(
                            colors: [Color(0xFF2563EB), Color(0xFF7C3AED)],
                            begin: Alignment.topLeft,
                            end: Alignment.bottomRight,
                          ),
                        ),
                        child: const Icon(Icons.settings_outlined,
                            size: 16, color: Colors.white),
                      ),
                      const SizedBox(width: 12),
                      const Expanded(
                        child: Text(
                          'API Settings',
                          style: TextStyle(
                            color: Colors.white,
                            fontSize: 15,
                            fontWeight: FontWeight.w600,
                            letterSpacing: 0.2,
                          ),
                        ),
                      ),
                      IconButton(
                        icon: Icon(Icons.close,
                            size: 18,
                            color: Colors.white.withValues(alpha: 0.4)),
                        onPressed: () => Navigator.of(ctx).pop(),
                        padding: EdgeInsets.zero,
                        constraints: const BoxConstraints(
                            minWidth: 32, minHeight: 32),
                      ),
                    ],
                  ),
                ),

                // ── Fields ──────────────────────────────────────────
                Padding(
                  padding: const EdgeInsets.fromLTRB(20, 16, 20, 8),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      // Backend URL
                      _SettingsLabel(
                        icon: Icons.dns_outlined,
                        label: 'Backend URL',
                        subtitle: 'Node.js server address',
                      ),
                      const SizedBox(height: 8),
                      TextField(
                        controller: urlCtrl,
                        style: const TextStyle(
                            color: Colors.white, fontSize: 13),
                        decoration: InputDecoration(
                          hintText: 'http://localhost:3939',
                          hintStyle: TextStyle(
                              color: Colors.white.withValues(alpha: 0.2),
                              fontSize: 13),
                          errorText: urlError,
                          filled: true,
                          fillColor: const Color(0xFF1A1D28),
                          border: OutlineInputBorder(
                            borderRadius: BorderRadius.circular(10),
                            borderSide: BorderSide(
                                color: Colors.white.withValues(alpha: 0.1),
                                width: 0.8),
                          ),
                          enabledBorder: OutlineInputBorder(
                            borderRadius: BorderRadius.circular(10),
                            borderSide: BorderSide(
                                color: Colors.white.withValues(alpha: 0.1),
                                width: 0.8),
                          ),
                          focusedBorder: OutlineInputBorder(
                            borderRadius: BorderRadius.circular(10),
                            borderSide: const BorderSide(
                                color: Color(0xFF2563EB), width: 1.2),
                          ),
                          contentPadding: const EdgeInsets.symmetric(
                              horizontal: 14, vertical: 12),
                        ),
                        onChanged: (_) {
                          if (urlError != null) {
                            setDlg(() => urlError = null);
                          }
                        },
                      ),

                      const SizedBox(height: 18),

                      // Gemini API Key
                      _SettingsLabel(
                        icon: Icons.auto_awesome_outlined,
                        label: 'Gemini API Key',
                        subtitle: 'Google AI Studio key (optional)',
                        badge: 'CLOUD',
                      ),
                      const SizedBox(height: 8),
                      TextField(
                        controller: keyCtrl,
                        obscureText: !keyVisible,
                        style: const TextStyle(
                            color: Colors.white, fontSize: 13),
                        decoration: InputDecoration(
                          hintText: 'AIza...',
                          hintStyle: TextStyle(
                              color: Colors.white.withValues(alpha: 0.2),
                              fontSize: 13),
                          filled: true,
                          fillColor: const Color(0xFF1A1D28),
                          border: OutlineInputBorder(
                            borderRadius: BorderRadius.circular(10),
                            borderSide: BorderSide(
                                color: Colors.white.withValues(alpha: 0.1),
                                width: 0.8),
                          ),
                          enabledBorder: OutlineInputBorder(
                            borderRadius: BorderRadius.circular(10),
                            borderSide: BorderSide(
                                color: Colors.white.withValues(alpha: 0.1),
                                width: 0.8),
                          ),
                          focusedBorder: OutlineInputBorder(
                            borderRadius: BorderRadius.circular(10),
                            borderSide: const BorderSide(
                                color: Color(0xFF7C3AED), width: 1.2),
                          ),
                          contentPadding: const EdgeInsets.symmetric(
                              horizontal: 14, vertical: 12),
                          suffixIcon: IconButton(
                            icon: Icon(
                              keyVisible
                                  ? Icons.visibility_off_outlined
                                  : Icons.visibility_outlined,
                              size: 18,
                              color: Colors.white.withValues(alpha: 0.3),
                            ),
                            onPressed: () =>
                                setDlg(() => keyVisible = !keyVisible),
                          ),
                        ),
                      ),

                      const SizedBox(height: 6),
                      Padding(
                        padding: const EdgeInsets.only(left: 2),
                        child: Text(
                          'Used for real-time news & research (Layer 1)',
                          style: TextStyle(
                            color: Colors.white.withValues(alpha: 0.25),
                            fontSize: 10.5,
                          ),
                        ),
                      ),
                    ],
                  ),
                ),

                // ── Actions ─────────────────────────────────────────
                Padding(
                  padding: const EdgeInsets.fromLTRB(20, 8, 20, 20),
                  child: Row(
                    children: [
                      // Reset
                      TextButton(
                        onPressed: () async {
                          await s.resetAll();
                          urlCtrl.text = SettingsService.defaultBackendUrl;
                          keyCtrl.text  = '';
                          setDlg(() => urlError = null);
                        },
                        style: TextButton.styleFrom(
                          foregroundColor:
                              Colors.white.withValues(alpha: 0.35),
                          padding: const EdgeInsets.symmetric(
                              horizontal: 12, vertical: 8),
                        ),
                        child: const Text('Reset', style: TextStyle(fontSize: 13)),
                      ),
                      const Spacer(),
                      // Cancel
                      TextButton(
                        onPressed: () => Navigator.of(ctx).pop(),
                        style: TextButton.styleFrom(
                          foregroundColor:
                              Colors.white.withValues(alpha: 0.5),
                          padding: const EdgeInsets.symmetric(
                              horizontal: 14, vertical: 8),
                        ),
                        child: const Text('Cancel', style: TextStyle(fontSize: 13)),
                      ),
                      const SizedBox(width: 8),
                      // Save
                      ElevatedButton(
                        onPressed: () async {
                          final url = urlCtrl.text.trim();
                          if (url.isNotEmpty &&
                              !url.startsWith('http')) {
                            setDlg(() => urlError =
                                'Must start with http:// or https://');
                            return;
                          }
                          await s.setBackendUrl(url);
                          await s.setGeminiApiKey(keyCtrl.text);
                          if (ctx.mounted) Navigator.of(ctx).pop();
                        },
                        style: ElevatedButton.styleFrom(
                          backgroundColor: const Color(0xFF2563EB),
                          foregroundColor: Colors.white,
                          padding: const EdgeInsets.symmetric(
                              horizontal: 18, vertical: 10),
                          shape: RoundedRectangleBorder(
                            borderRadius: BorderRadius.circular(10),
                          ),
                          elevation: 0,
                        ),
                        child: const Text('Save',
                            style: TextStyle(fontSize: 13, fontWeight: FontWeight.w600)),
                      ),
                    ],
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );

    urlCtrl.dispose();
    keyCtrl.dispose();
  }

  // ── Build ───────────────────────────────────────────────────────────
  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: Colors.transparent,
      body: AnimatedBuilder(
        animation: _anim,
        builder: (context, _) {
          final t = Curves.easeInOutCubic.transform(_anim.value);

          // Panel sizes
          const smallW = 200.0;
          const smallH = 160.0;
          final fullW = MediaQuery.of(context).size.width - 12;
          final fullH = MediaQuery.of(context).size.height - 12;

          final panelW = smallW + (fullW - smallW) * t;
          final panelH = smallH + (fullH - smallH) * t;

          // Orb size: 110 → 55
          final orbSize = 110.0 - (55.0 * t);

          return Stack(
            children: [
              // ── Animated dark panel ─────────────────────────────
              Positioned(
                right: 6,
                bottom: 6,
                width: panelW,
                height: panelH,
                child: Container(
                  decoration: const BoxDecoration(
                    color: Colors.transparent,
                  ),
                  clipBehavior: Clip.antiAlias,
                  child: Stack(
                    children: [
                      // ── Messages (fade in when open) ──────────
                      if (_chatOpen || _anim.value > 0)
                        Positioned.fill(
                          bottom: 75,
                          child: Opacity(
                            opacity: t,
                            child: _buildMessages(),
                          ),
                        ),

                      // ── Orb ───────────────────────────────────
                      // Moves from center to bottom-left
                      Positioned(
                        left: _orbLeft(t, panelW, orbSize),
                        bottom: _orbBottom(t, panelH, orbSize),
                        child: AnimatedOrb(
                          onTap: _toggle,
                          state: _orbState,
                          size: orbSize,
                        ),
                      ),

                      // ── Three-dot menu (top-right, visible when chat open) ──
                      if (_chatOpen || _anim.value > 0.5)
                        Positioned(
                          top: 6,
                          right: 4,
                          child: Opacity(
                            opacity: t,
                            child: _ThreeDotMenu(
                              onSettings: _showSettingsDialog,
                              onClearChat: () =>
                                  setState(() => _messages.clear()),
                            ),
                          ),
                        ),

                      // ── Input bar (slides in) ─────────────────
                      if (_chatOpen || _anim.value > 0)
                        Positioned(
                          left: orbSize + 22,
                          right: 12,
                          bottom: 14,
                          child: Opacity(
                            opacity: t,
                            child: Transform.translate(
                              offset: Offset((1 - t) * 200, 0),
                              child: _buildInput(),
                            ),
                          ),
                        ),
                    ],
                  ),
                ),
              ),
            ],
          );
        },
      ),
    );
  }

  // ── Orb position helpers (center-X → left, bottom stays fixed) ──────
  double _orbLeft(double t, double panelW, double orbSize) {
    final centerX = (panelW - orbSize) / 2;
    const endX = 12.0;
    return centerX + (endX - centerX) * t;
  }

  double _orbBottom(double t, double panelH, double orbSize) {
    // Keep bottom fixed — no vertical movement
    return 14.0;
  }

  // ── Messages ──────────────────────────────────────────────────────
  Widget _buildMessages() {
    if (_messages.isEmpty) return const SizedBox.shrink();

    return ListView.builder(
      controller: _scroll,
      reverse: true,
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
      itemCount: _messages.length,
      itemBuilder: (context, i) {
        final idx = _messages.length - 1 - i;
        final msg = _messages[idx];
        final isUser = msg.isUser;
        final streaming = _isStreaming && idx == _streamIdx;

        // ── Error bubble ───────────────────────────────────────────────────
        if (msg.isError) {
          final errorType = msg.toolName ?? 'unknown'; // stored in toolName
          Color borderColor;
          Color bgColor;
          Color iconColor;
          IconData icon;
          String label;

          switch (errorType) {
            case 'timeout':
              borderColor = const Color(0xFFF97316); // orange
              bgColor     = const Color(0xFF2A1A0E);
              iconColor   = const Color(0xFFF97316);
              icon        = Icons.hourglass_disabled_outlined;
              label       = 'Timeout';
              break;
            case 'offline':
              borderColor = const Color(0xFFFBBF24); // amber
              bgColor     = const Color(0xFF252010);
              iconColor   = const Color(0xFFFBBF24);
              icon        = Icons.wifi_off_outlined;
              label       = 'Offline';
              break;
            case 'ssl':
              borderColor = const Color(0xFFEF4444); // red
              bgColor     = const Color(0xFF2A0E0E);
              iconColor   = const Color(0xFFEF4444);
              icon        = Icons.lock_outline;
              label       = 'SSL Error';
              break;
            default:
              borderColor = const Color(0xFFEF4444);
              bgColor     = const Color(0xFF2A0E0E);
              iconColor   = const Color(0xFFEF4444);
              icon        = Icons.error_outline_rounded;
              label       = 'Error';
          }

          return TweenAnimationBuilder<double>(
            tween: Tween(begin: 0.0, end: 1.0),
            duration: const Duration(milliseconds: 300),
            curve: Curves.easeOutCubic,
            builder: (context, val, child) => Opacity(
              opacity: val,
              child: Transform.translate(
                offset: Offset(0, (1 - val) * 8),
                child: child,
              ),
            ),
            child: Center(
              child: Container(
                margin: const EdgeInsets.symmetric(vertical: 6, horizontal: 8),
                padding: const EdgeInsets.all(11),
                constraints: const BoxConstraints(maxWidth: 300),
                decoration: BoxDecoration(
                  color: bgColor,
                  borderRadius: BorderRadius.circular(12),
                  border: Border.all(
                    color: borderColor.withValues(alpha: 0.45),
                    width: 0.9,
                  ),
                ),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    // Header row
                    Row(
                      children: [
                        Icon(icon, size: 13, color: iconColor),
                        const SizedBox(width: 7),
                        Text(
                          label,
                          style: TextStyle(
                            color: iconColor,
                            fontSize: 11,
                            fontWeight: FontWeight.w600,
                            letterSpacing: 0.3,
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 7),
                    // Error message
                    Text(
                      msg.content,
                      style: TextStyle(
                        color: Colors.white.withValues(alpha: 0.7),
                        fontSize: 11.5,
                        height: 1.5,
                      ),
                    ),
                  ],
                ),
              ),
            ),
          );
        }

        if (msg.isSystem) {
          return Center(
            child: Padding(
              padding: const EdgeInsets.symmetric(vertical: 4),
              child: Text(msg.content,
                  style: TextStyle(
                      color: Colors.white.withValues(alpha: 0.3),
                      fontSize: 10)),
            ),
          );
        }


        if (msg.isToolCall || msg.isToolResult) {
          final isPending = msg.isToolCall;
          final toolName = msg.toolName ?? 'unknown';
          final args = msg.toolArgs ?? '';
          final result = msg.toolResult ?? '';

          IconData icon = Icons.settings_outlined;
          Color accentColor = const Color(0xFF60A5FA); // Blue
          if (toolName.contains('file') || toolName.contains('dir')) {
            icon = Icons.folder_open_outlined;
            accentColor = const Color(0xFFFBBF24); // Amber
          } else if (toolName.contains('command') || toolName.contains('terminal')) {
            icon = Icons.terminal_outlined;
            accentColor = const Color(0xFF10B981); // Emerald
          } else if (toolName.contains('screenshot')) {
            icon = Icons.camera_alt_outlined;
            accentColor = const Color(0xFFEC4899); // Pink
          } else if (toolName.contains('volume')) {
            icon = Icons.volume_up_outlined;
            accentColor = const Color(0xFF8B5CF6); // Purple
          } else if (toolName.contains('timer')) {
            icon = Icons.timer_outlined;
            accentColor = const Color(0xFFEF4444); // Red
          } else if (toolName.contains('speak')) {
            icon = Icons.record_voice_over_outlined;
            accentColor = const Color(0xFFF97316); // Orange
          }

          return Center(
            child: Container(
              margin: const EdgeInsets.symmetric(vertical: 6, horizontal: 12),
              padding: const EdgeInsets.all(10),
              constraints: const BoxConstraints(maxWidth: 280),
              decoration: BoxDecoration(
                color: const Color(0xFF1F222B),
                borderRadius: BorderRadius.circular(12),
                border: Border.all(
                  color: isPending 
                      ? accentColor.withValues(alpha: 0.4) 
                      : Colors.white.withValues(alpha: 0.08),
                  width: 0.8,
                ),
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    children: [
                      Icon(icon, size: 14, color: accentColor),
                      const SizedBox(width: 8),
                      Expanded(
                        child: Text(
                          isPending ? 'Executing $toolName...' : 'Completed $toolName',
                          style: TextStyle(
                            color: Colors.white.withValues(alpha: 0.85),
                            fontWeight: FontWeight.w500,
                            fontSize: 11,
                          ),
                        ),
                      ),
                      if (isPending)
                        const SizedBox(
                          width: 10,
                          height: 10,
                          child: CircularProgressIndicator(
                            strokeWidth: 1.5,
                            color: Colors.white,
                          ),
                        )
                      else
                        Icon(Icons.check_circle_outline, size: 14, color: accentColor),
                    ],
                  ),
                  if (args.isNotEmpty) ...[
                    const SizedBox(height: 6),
                    Container(
                      width: double.infinity,
                      padding: const EdgeInsets.all(6),
                      decoration: BoxDecoration(
                        color: Colors.black.withValues(alpha: 0.2),
                        borderRadius: BorderRadius.circular(6),
                      ),
                      child: Text(
                        args,
                        style: TextStyle(
                          color: Colors.white.withValues(alpha: 0.5),
                          fontFamily: 'monospace',
                          fontSize: 9.5,
                        ),
                      ),
                    ),
                  ],
                  if (!isPending && result.isNotEmpty) ...[
                    const SizedBox(height: 4),
                    Text(
                      result.length > 150 ? '${result.substring(0, 150)}...' : result,
                      style: TextStyle(
                        color: Colors.white.withValues(alpha: 0.4),
                        fontSize: 10,
                      ),
                    ),
                  ]
                ],
              ),
            ),
          );
        }

        if (msg.isAssistant && msg.content.isEmpty && !streaming) {
          return const SizedBox.shrink();
        }

        return TweenAnimationBuilder<double>(
          tween: Tween(begin: 0.0, end: 1.0),
          duration: const Duration(milliseconds: 250),
          curve: Curves.easeOutCubic,
          builder: (context, val, child) {
            return Transform.translate(
              offset: Offset(0, (1 - val) * 10),
              child: Opacity(opacity: val, child: child),
            );
          },
          child: Align(
            alignment: isUser ? Alignment.centerRight : Alignment.centerLeft,
            child: Container(
              constraints: const BoxConstraints(maxWidth: 280),
              margin: const EdgeInsets.symmetric(vertical: 3),
              padding:
                  const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
              decoration: BoxDecoration(
                color: isUser
                    ? const Color(0xFF2563EB)
                    : const Color(0xFF1F222B),
                border: Border.all(
                  color: Colors.white.withValues(alpha: 0.08),
                  width: 0.5,
                ),
                borderRadius: BorderRadius.only(
                  topLeft: const Radius.circular(16),
                  topRight: const Radius.circular(16),
                  bottomLeft: Radius.circular(isUser ? 16 : 4),
                  bottomRight: Radius.circular(isUser ? 4 : 16),
                ),
              ),
              child: Row(
                mainAxisSize: MainAxisSize.min,
                crossAxisAlignment: CrossAxisAlignment.end,
                children: [
                  Flexible(
                    child: Text(
                      msg.content.isEmpty ? '…' : msg.content,
                      style: TextStyle(
                        color: Colors.white
                            .withValues(alpha: isUser ? 0.92 : 0.82),
                        fontSize: 13,
                        height: 1.45,
                      ),
                    ),
                  ),
                  if (streaming) ...[
                    const SizedBox(width: 4),
                    _BlinkingCursor(),
                  ],
                ],
              ),
            ),
          ),
        );
      },
    );
  }

  // ── Input bar ─────────────────────────────────────────────────────
  Widget _buildInput() {
    return Container(
      height: 46,
      decoration: BoxDecoration(
        color: const Color(0xFF1F222B),
        borderRadius: BorderRadius.circular(23),
        border: Border.all(
          color: Colors.white.withValues(alpha: 0.1),
          width: 0.5,
        ),
      ),
      child: Row(
        children: [
          Expanded(
            child: TextField(
              controller: _textCtrl,
              focusNode: _focusNode,
              enabled: !_isStreaming,
              style: TextStyle(
                color: Colors.white.withValues(alpha: 0.9),
                fontSize: 13,
              ),
              decoration: InputDecoration(
                hintText: 'Ask anything...',
                hintStyle: TextStyle(
                  color: Colors.white.withValues(alpha: 0.2),
                  fontSize: 13,
                ),
                border: InputBorder.none,
                contentPadding:
                    const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
              ),
              onSubmitted: (_) => _send(),
            ),
          ),
          Padding(
            padding: const EdgeInsets.only(right: 5),
            child: _SendBtn(onTap: _isStreaming ? null : _send),
          ),
        ],
      ),
    );
  }
}

// ── Blinking cursor ──────────────────────────────────────────────────────
class _BlinkingCursor extends StatefulWidget {
  @override
  State<_BlinkingCursor> createState() => _BlinkingCursorState();
}

class _BlinkingCursorState extends State<_BlinkingCursor>
    with SingleTickerProviderStateMixin {
  late AnimationController _c;
  @override
  void initState() {
    super.initState();
    _c = AnimationController(
        vsync: this, duration: const Duration(milliseconds: 500))
      ..repeat(reverse: true);
  }

  @override
  void dispose() {
    _c.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return FadeTransition(
      opacity: _c,
      child: Container(
        width: 2,
        height: 14,
        decoration: BoxDecoration(
          color: const Color(0xFF3B82F6),
          borderRadius: BorderRadius.circular(1),
        ),
      ),
    );
  }
}

// ── Send button ──────────────────────────────────────────────────────────
class _SendBtn extends StatefulWidget {
  final VoidCallback? onTap;
  const _SendBtn({this.onTap});
  @override
  State<_SendBtn> createState() => _SendBtnState();
}

class _SendBtnState extends State<_SendBtn> {
  bool _h = false;
  @override
  Widget build(BuildContext context) {
    return MouseRegion(
      onEnter: (_) => setState(() => _h = true),
      onExit: (_) => setState(() => _h = false),
      child: GestureDetector(
        onTap: widget.onTap,
        child: AnimatedContainer(
          duration: const Duration(milliseconds: 120),
          width: 36,
          height: 36,
          decoration: BoxDecoration(
            shape: BoxShape.circle,
            color: _h
                ? const Color(0xFF2563EB)
                : const Color(0xFF2563EB).withValues(alpha: 0.5),
          ),
          child: Icon(Icons.arrow_upward_rounded,
              size: 16,
              color: Colors.white.withValues(alpha: _h ? 1 : 0.7)),
        ),
      ),
    );
  }
}

// ── Three-dot menu ────────────────────────────────────────────────────────
class _ThreeDotMenu extends StatefulWidget {
  final VoidCallback onSettings;
  final VoidCallback onClearChat;
  const _ThreeDotMenu({required this.onSettings, required this.onClearChat});

  @override
  State<_ThreeDotMenu> createState() => _ThreeDotMenuState();
}

class _ThreeDotMenuState extends State<_ThreeDotMenu> {
  bool _hovering = false;

  @override
  Widget build(BuildContext context) {
    return MouseRegion(
      onEnter: (_) => setState(() => _hovering = true),
      onExit: (_) => setState(() => _hovering = false),
      child: PopupMenuButton<String>(
        tooltip: 'Options',
        padding: EdgeInsets.zero,
        constraints: const BoxConstraints(),
        offset: const Offset(0, 32),
        color: const Color(0xFF1A1D28),
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(12),
          side: BorderSide(
            color: Colors.white.withValues(alpha: 0.08),
            width: 0.8,
          ),
        ),
        elevation: 16,
        onSelected: (value) {
          if (value == 'settings') widget.onSettings();
          if (value == 'clear') widget.onClearChat();
        },
        itemBuilder: (context) => [
          PopupMenuItem<String>(
            value: 'settings',
            height: 42,
            child: Row(
              children: [
                Container(
                  width: 28,
                  height: 28,
                  decoration: BoxDecoration(
                    shape: BoxShape.circle,
                    gradient: const LinearGradient(
                      colors: [Color(0xFF2563EB), Color(0xFF7C3AED)],
                      begin: Alignment.topLeft,
                      end: Alignment.bottomRight,
                    ),
                  ),
                  child: const Icon(Icons.key_outlined,
                      size: 14, color: Colors.white),
                ),
                const SizedBox(width: 10),
                const Text(
                  'API Settings',
                  style: TextStyle(
                    color: Colors.white,
                    fontSize: 13,
                    fontWeight: FontWeight.w500,
                  ),
                ),
              ],
            ),
          ),
          PopupMenuDivider(height: 1),
          PopupMenuItem<String>(
            value: 'clear',
            height: 42,
            child: Row(
              children: [
                Container(
                  width: 28,
                  height: 28,
                  decoration: BoxDecoration(
                    shape: BoxShape.circle,
                    color: Colors.white.withValues(alpha: 0.06),
                  ),
                  child: Icon(Icons.delete_sweep_outlined,
                      size: 14,
                      color: Colors.white.withValues(alpha: 0.6)),
                ),
                const SizedBox(width: 10),
                Text(
                  'Clear Chat',
                  style: TextStyle(
                    color: Colors.white.withValues(alpha: 0.7),
                    fontSize: 13,
                    fontWeight: FontWeight.w500,
                  ),
                ),
              ],
            ),
          ),
        ],
        child: AnimatedContainer(
          duration: const Duration(milliseconds: 150),
          width: 30,
          height: 30,
          decoration: BoxDecoration(
            shape: BoxShape.circle,
            color: _hovering
                ? Colors.white.withValues(alpha: 0.12)
                : Colors.white.withValues(alpha: 0.0),
          ),
          child: Icon(
            Icons.more_vert_rounded,
            size: 18,
            color: Colors.white.withValues(alpha: _hovering ? 0.9 : 0.5),
          ),
        ),
      ),
    );
  }
}

// ── Settings label helper ─────────────────────────────────────────────────
class _SettingsLabel extends StatelessWidget {
  final IconData icon;
  final String label;
  final String subtitle;
  final String? badge;

  const _SettingsLabel({
    required this.icon,
    required this.label,
    required this.subtitle,
    this.badge,
  });

  @override
  Widget build(BuildContext context) {
    return Row(
      children: [
        Icon(icon, size: 14, color: Colors.white.withValues(alpha: 0.45)),
        const SizedBox(width: 7),
        Text(
          label,
          style: const TextStyle(
            color: Colors.white,
            fontSize: 12.5,
            fontWeight: FontWeight.w600,
          ),
        ),
        const SizedBox(width: 6),
        Text(
          subtitle,
          style: TextStyle(
            color: Colors.white.withValues(alpha: 0.3),
            fontSize: 11,
          ),
        ),
        if (badge != null) ...[
          const Spacer(),
          Container(
            padding:
                const EdgeInsets.symmetric(horizontal: 7, vertical: 2),
            decoration: BoxDecoration(
              gradient: const LinearGradient(
                colors: [Color(0xFF7C3AED), Color(0xFF2563EB)],
              ),
              borderRadius: BorderRadius.circular(20),
            ),
            child: Text(
              badge!,
              style: const TextStyle(
                color: Colors.white,
                fontSize: 9,
                fontWeight: FontWeight.w700,
                letterSpacing: 0.5,
              ),
            ),
          ),
        ],
      ],
    );
  }
}

