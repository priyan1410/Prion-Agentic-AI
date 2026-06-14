// ── Chat Panel – Glassmorphic, no header name, transparent ──────────────────

import 'dart:ui';
import 'dart:async';
import 'package:flutter/material.dart';
import '../theme/app_theme.dart';
import '../models/message.dart';
import '../services/chat_service.dart';
import '../widgets/animated_orb.dart';
import 'message_bubble.dart';
import 'typing_dots.dart';
import 'input_bar.dart';

class ChatPanel extends StatefulWidget {
  final VoidCallback onClose;
  final ValueChanged<OrbState> onOrbStateChange;

  const ChatPanel({
    super.key,
    required this.onClose,
    required this.onOrbStateChange,
  });

  @override
  State<ChatPanel> createState() => _ChatPanelState();
}

class _ChatPanelState extends State<ChatPanel> {
  final ChatService _chatService = ChatService();
  final ScrollController _scrollController = ScrollController();
  final List<ChatMessage> _messages = [];
  String _status = 'Connecting…';
  bool _isStreaming = false;
  bool _inputEnabled = true;
  int? _streamingIndex;

  @override
  void initState() {
    super.initState();
    _checkHealth();
  }

  Future<void> _checkHealth() async {
    final status = await _chatService.checkHealth();
    if (mounted) setState(() => _status = status);
  }

  void _scrollToBottom() {
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (_scrollController.hasClients) {
        _scrollController.animateTo(
          _scrollController.position.maxScrollExtent,
          duration: const Duration(milliseconds: 200),
          curve: Curves.easeOut,
        );
      }
    });
  }

  void _clear() {
    setState(() {
      _messages.clear();
      _streamingIndex = null;
      _isStreaming = false;
      _inputEnabled = true;
    });
    widget.onOrbStateChange(OrbState.idle);
  }

  Future<void> _send(String text) async {
    if (text.isEmpty) return;

    setState(() {
      _messages.add(ChatMessage.user(text));
      _isStreaming = true;
      _inputEnabled = false;
      _status = 'Thinking…';
    });
    widget.onOrbStateChange(OrbState.thinking);
    _scrollToBottom();

    try {
      final aiMessage = ChatMessage.assistant('');
      setState(() {
        _messages.add(aiMessage);
        _streamingIndex = _messages.length - 1;
      });

      final apiMessages = _messages
          .where((m) => m.role == 'user' || m.role == 'assistant')
          .where((m) => m.content.isNotEmpty)
          .map((m) => ChatMessage(role: m.role, content: m.content))
          .toList();

      if (apiMessages.isNotEmpty && apiMessages.last.content.isEmpty) {
        apiMessages.removeLast();
      }

      bool firstToken = true;
      await for (final token in _chatService.streamChat(apiMessages)) {
        if (!mounted) return;
        if (firstToken) {
          firstToken = false;
          widget.onOrbStateChange(OrbState.speaking);
          setState(() => _status = 'Speaking…');
        }
        setState(() => _messages[_streamingIndex!].content += token);
        _scrollToBottom();
      }
    } catch (e) {
      if (mounted) {
        setState(() => _messages.add(ChatMessage.system('⚠ Error: $e')));
      }
    } finally {
      if (mounted) {
        setState(() {
          _isStreaming = false;
          _inputEnabled = true;
          _streamingIndex = null;
          _status = 'Online';
        });
        widget.onOrbStateChange(OrbState.idle);
        _scrollToBottom();
      }
    }
  }

  @override
  void dispose() {
    _scrollController.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    // ── Glassmorphic container ───────────────────────────────────────────
    return ClipRRect(
      borderRadius: BorderRadius.circular(20),
      child: BackdropFilter(
        filter: ImageFilter.blur(sigmaX: 25, sigmaY: 25),
        child: Container(
          decoration: BoxDecoration(
            // Semi-transparent dark glass
            color: const Color(0xFF0a0e1a).withValues(alpha: 0.75),
            borderRadius: BorderRadius.circular(20),
            border: Border.all(
              color: Colors.white.withValues(alpha: 0.08),
              width: 1,
            ),
            boxShadow: [
              BoxShadow(
                color: Colors.black.withValues(alpha: 0.3),
                blurRadius: 20,
                offset: const Offset(0, 4),
              ),
            ],
          ),
          child: Column(
            children: [
              // ── Minimal top bar (just status + actions) ─────────────
              _buildTopBar(),

              // ── Messages ───────────────────────────────────────────
              Expanded(child: _buildMessageList()),

              // ── Glass input bar ────────────────────────────────────
              _buildGlassInput(),
            ],
          ),
        ),
      ),
    );
  }

  Widget _buildTopBar() {
    return Container(
      height: 40,
      padding: const EdgeInsets.symmetric(horizontal: 12),
      decoration: BoxDecoration(
        border: Border(
          bottom: BorderSide(
            color: Colors.white.withValues(alpha: 0.06),
            width: 1,
          ),
        ),
      ),
      child: Row(
        children: [
          // Status dot
          Container(
            width: 6,
            height: 6,
            decoration: BoxDecoration(
              shape: BoxShape.circle,
              color: _status.contains('Online') || _status.contains('Speaking')
                  ? const Color(0xFF22C55E)
                  : _status.contains('Thinking')
                      ? const Color(0xFFFBBF24)
                      : const Color(0xFFEF4444),
            ),
          ),
          const SizedBox(width: 8),
          Text(
            _status,
            style: TextStyle(
              color: Colors.white.withValues(alpha: 0.4),
              fontSize: 10,
            ),
          ),
          const Spacer(),
          // Clear button
          _GlassIconButton(
            icon: Icons.refresh_rounded,
            onTap: _clear,
          ),
          const SizedBox(width: 4),
          // Close button
          _GlassIconButton(
            icon: Icons.close_rounded,
            onTap: widget.onClose,
          ),
        ],
      ),
    );
  }

  Widget _buildMessageList() {
    if (_messages.isEmpty && !_isStreaming) {
      return Center(
        child: Text(
          'Ask me anything…',
          style: TextStyle(
            color: Colors.white.withValues(alpha: 0.2),
            fontSize: 13,
          ),
        ),
      );
    }

    return ListView.builder(
      controller: _scrollController,
      padding: const EdgeInsets.symmetric(vertical: 8, horizontal: 4),
      itemCount: _messages.length + (_isStreaming && _streamingIndex == null ? 1 : 0),
      itemBuilder: (context, index) {
        if (index >= _messages.length) {
          return const TypingDots();
        }

        final msg = _messages[index];

        if (msg.isSystem) {
          return Padding(
            padding: const EdgeInsets.symmetric(vertical: 6),
            child: Center(
              child: Text(
                msg.content,
                style: TextStyle(
                  color: Colors.white.withValues(alpha: 0.3),
                  fontSize: 10,
                ),
              ),
            ),
          );
        }

        return MessageBubble(
          message: msg,
          isStreaming: _isStreaming && index == _streamingIndex,
        );
      },
    );
  }

  Widget _buildGlassInput() {
    return Container(
      padding: const EdgeInsets.all(10),
      decoration: BoxDecoration(
        border: Border(
          top: BorderSide(
            color: Colors.white.withValues(alpha: 0.06),
            width: 1,
          ),
        ),
      ),
      child: InputBar(
        onSend: _send,
        enabled: _inputEnabled,
      ),
    );
  }
}

class _GlassIconButton extends StatefulWidget {
  final IconData icon;
  final VoidCallback onTap;

  const _GlassIconButton({required this.icon, required this.onTap});

  @override
  State<_GlassIconButton> createState() => _GlassIconButtonState();
}

class _GlassIconButtonState extends State<_GlassIconButton> {
  bool _hovered = false;

  @override
  Widget build(BuildContext context) {
    return MouseRegion(
      onEnter: (_) => setState(() => _hovered = true),
      onExit: (_) => setState(() => _hovered = false),
      child: GestureDetector(
        onTap: widget.onTap,
        child: AnimatedContainer(
          duration: const Duration(milliseconds: 150),
          width: 28,
          height: 28,
          decoration: BoxDecoration(
            shape: BoxShape.circle,
            color: _hovered
                ? Colors.white.withValues(alpha: 0.12)
                : Colors.transparent,
          ),
          child: Icon(
            widget.icon,
            size: 14,
            color: Colors.white.withValues(alpha: _hovered ? 0.6 : 0.3),
          ),
        ),
      ),
    );
  }
}
