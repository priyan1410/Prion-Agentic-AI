// ── Input Bar – Glassmorphic style ──────────────────────────────────────────

import 'package:flutter/material.dart';

class InputBar extends StatefulWidget {
  final ValueChanged<String> onSend;
  final VoidCallback? onMic;
  final bool enabled;
  final bool micAvailable;
  final bool isListening;

  const InputBar({
    super.key,
    required this.onSend,
    this.onMic,
    this.enabled = true,
    this.micAvailable = false,
    this.isListening = false,
  });

  @override
  State<InputBar> createState() => _InputBarState();
}

class _InputBarState extends State<InputBar> {
  final _controller = TextEditingController();
  final _focusNode = FocusNode();

  void _send() {
    final text = _controller.text.trim();
    if (text.isEmpty || !widget.enabled) return;
    widget.onSend(text);
    _controller.clear();
    _focusNode.requestFocus();
  }

  @override
  void dispose() {
    _controller.dispose();
    _focusNode.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return Row(
      children: [
        // Text field
        Expanded(
          child: Container(
            height: 40,
            decoration: BoxDecoration(
              color: Colors.white.withValues(alpha: 0.06),
              borderRadius: BorderRadius.circular(20),
              border: Border.all(
                color: Colors.white.withValues(alpha: 0.08),
                width: 1,
              ),
            ),
            child: TextField(
              controller: _controller,
              focusNode: _focusNode,
              enabled: widget.enabled,
              style: TextStyle(
                color: Colors.white.withValues(alpha: 0.9),
                fontSize: 12,
              ),
              decoration: InputDecoration(
                hintText: 'Type a message…',
                hintStyle: TextStyle(
                  color: Colors.white.withValues(alpha: 0.2),
                  fontSize: 12,
                ),
                border: InputBorder.none,
                contentPadding:
                    const EdgeInsets.symmetric(horizontal: 16, vertical: 10),
              ),
              onSubmitted: (_) => _send(),
            ),
          ),
        ),
        const SizedBox(width: 8),

        // Send button
        _SendButton(onTap: widget.enabled ? _send : null),
      ],
    );
  }
}

class _SendButton extends StatefulWidget {
  final VoidCallback? onTap;
  const _SendButton({this.onTap});

  @override
  State<_SendButton> createState() => _SendButtonState();
}

class _SendButtonState extends State<_SendButton> {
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
          width: 36,
          height: 36,
          decoration: BoxDecoration(
            shape: BoxShape.circle,
            color: _hovered
                ? const Color(0xFF2563EB)
                : const Color(0xFF2563EB).withValues(alpha: 0.6),
          ),
          child: Icon(
            Icons.arrow_upward_rounded,
            size: 16,
            color: Colors.white.withValues(alpha: _hovered ? 1.0 : 0.8),
          ),
        ),
      ),
    );
  }
}
