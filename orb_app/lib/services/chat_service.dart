// ── Chat Service – HTTP + SSE client to Node.js backend ─────────────────────

import 'dart:async';
import 'dart:convert';
import 'package:http/http.dart' as http;
import '../models/message.dart';
import 'settings_service.dart';

class ChatService {
  /// Always reads the live URL from settings so changes take effect immediately.
  String get _baseUrl => SettingsService.instance.backendUrl;

  /// Check backend health – returns status message
  Future<String> checkHealth() async {
    try {
      final res = await http
          .get(Uri.parse('$_baseUrl/api/health'))
          .timeout(const Duration(seconds: 5));

      final data = jsonDecode(res.body);
      return data['message'] ?? 'Unknown status';
    } catch (e) {
      return 'Backend offline – run: npm run dev';
    }
  }

  /// Stream chat response from backend SSE endpoint.
  /// Yields individual tokens as they arrive.
  Stream<String> streamChat(List<ChatMessage> messages) async* {
    final client = http.Client();
    try {
      final request = http.Request(
        'POST',
        Uri.parse('$_baseUrl/api/chat'),
      );
      request.headers['Content-Type'] = 'application/json';
      request.body = jsonEncode({
        'messages': messages
            .where((m) => m.role == 'user' || m.role == 'assistant')
            .map((m) => m.toJson())
            .toList(),
      });

      final response = await client.send(request).timeout(
            const Duration(seconds: 120),
          );

      if (response.statusCode != 200) {
        yield jsonEncode({'error': 'Server returned ${response.statusCode}', 'done': true});
        return;
      }

      // Parse SSE stream
      String buffer = '';
      await for (final chunk in response.stream.transform(utf8.decoder)) {
        buffer += chunk;
        final lines = buffer.split('\n');
        buffer = lines.removeLast(); // Keep incomplete line in buffer

        for (final line in lines) {
          final trimmed = line.trim();
          if (trimmed.isEmpty) continue;

          if (trimmed.startsWith('data: ')) {
            final jsonStr = trimmed.substring(6);
            try {
              // Ensure it's valid JSON
              jsonDecode(jsonStr);
              yield jsonStr;
            } catch (_) {
              // Skip malformed JSON
            }
          }
        }
      }
    } on TimeoutException {
      yield jsonEncode({
        'error': '⏱ Request timed out — Ollama may still be loading the model. Try again in a moment.',
        'error_type': 'timeout',
        'done': true,
      });
    } catch (e) {
      final msg = e.toString();
      String friendly;
      String type;

      if (msg.contains('Connection refused') ||
          msg.contains('SocketException') ||
          msg.contains('Failed host lookup') ||
          msg.contains('Network is unreachable')) {
        friendly = '🔌 Cannot reach the backend. Make sure the server is running:\n  npm run dev  (port 3939)';
        type = 'offline';
      } else if (msg.contains('HandshakeException') ||
          msg.contains('CERTIFICATE')) {
        friendly = '🔒 SSL/TLS error connecting to backend.';
        type = 'ssl';
      } else {
        friendly = '⚠ Connection error: $msg';
        type = 'unknown';
      }

      yield jsonEncode({'error': friendly, 'error_type': type, 'done': true});
    } finally {
      client.close();
    }
  }

  /// Get available models
  Future<List<String>> getModels() async {
    try {
      final res = await http
          .get(Uri.parse('$_baseUrl/api/models'))
          .timeout(const Duration(seconds: 5));
      final data = jsonDecode(res.body);
      final models = data['models'] as List<dynamic>? ?? [];
      return models.map((m) => m['name'].toString()).toList();
    } catch (e) {
      return [];
    }
  }
}
