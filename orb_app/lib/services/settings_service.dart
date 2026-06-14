// ── Settings Service – Persists API configuration ──────────────────────────

import 'package:shared_preferences/shared_preferences.dart';

class SettingsService {
  static const String _keyBackendUrl = 'prion_backend_url';
  static const String _keyGeminiKey  = 'prion_gemini_api_key';

  static const String defaultBackendUrl = 'http://localhost:3939';

  static SettingsService? _instance;
  static SettingsService get instance => _instance ??= SettingsService._();
  SettingsService._();

  late SharedPreferences _prefs;
  bool _initialized = false;

  Future<void> init() async {
    if (_initialized) return;
    _prefs = await SharedPreferences.getInstance();
    _initialized = true;
  }

  // ── Backend URL ─────────────────────────────────────────────────────────────

  String get backendUrl =>
      _prefs.getString(_keyBackendUrl) ?? defaultBackendUrl;

  Future<void> setBackendUrl(String url) async {
    final clean = url.trim().replaceAll(RegExp(r'/$'), '');
    await _prefs.setString(_keyBackendUrl, clean.isEmpty ? defaultBackendUrl : clean);
  }

  // ── Gemini API Key ──────────────────────────────────────────────────────────

  String get geminiApiKey => _prefs.getString(_keyGeminiKey) ?? '';

  Future<void> setGeminiApiKey(String key) async {
    await _prefs.setString(_keyGeminiKey, key.trim());
  }

  // ── Reset ────────────────────────────────────────────────────────────────────

  Future<void> resetAll() async {
    await _prefs.remove(_keyBackendUrl);
    await _prefs.remove(_keyGeminiKey);
  }
}
