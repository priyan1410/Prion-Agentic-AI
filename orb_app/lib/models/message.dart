// ── Chat message model ──────────────────────────────────────────────────────

class ChatMessage {
  final String role;
  String content;
  final String? toolName;
  final String? toolArgs;
  final String? toolResult;
  final DateTime timestamp;

  ChatMessage({
    required this.role,
    required this.content,
    this.toolName,
    this.toolArgs,
    this.toolResult,
    DateTime? timestamp,
  }) : timestamp = timestamp ?? DateTime.now();

  bool get isUser => role == 'user';
  bool get isAssistant => role == 'assistant';
  bool get isSystem => role == 'system';
  bool get isToolCall => role == 'tool_call';
  bool get isToolResult => role == 'tool_result';
  bool get isError => role == 'error';

  String get formattedTime {
    return '${timestamp.hour.toString().padLeft(2, '0')}:'
        '${timestamp.minute.toString().padLeft(2, '0')}';
  }

  Map<String, dynamic> toJson() => {
        'role': role,
        'content': content,
      };

  factory ChatMessage.user(String content) =>
      ChatMessage(role: 'user', content: content);

  factory ChatMessage.assistant(String content) =>
      ChatMessage(role: 'assistant', content: content);

  factory ChatMessage.system(String content) =>
      ChatMessage(role: 'system', content: content);
}
