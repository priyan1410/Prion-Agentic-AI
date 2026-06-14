// ── App Theme – Premium dark palette ────────────────────────────────────────
// Ported from the Python Orb Assistant color scheme

import 'package:flutter/material.dart';

class AppColors {
  // Background layers
  static const Color bg      = Color(0xFF07090F);
  static const Color surface = Color(0xFF0C1220);
  static const Color surface2 = Color(0xFF0F1829);
  static const Color surface3 = Color(0xFF091422);
  static const Color border  = Color(0xFF162235);

  // User bubble
  static const Color userBubble      = Color(0xFF1A3FA0);
  static const Color userBubbleHover = Color(0xFF2452C0);

  // AI bubble
  static const Color aiBubble = Color(0xFF0C1729);

  // Text
  static const Color textPrimary   = Color(0xFFDDE8FF);
  static const Color textSecondary = Color(0xFF364E6A);
  static const Color textMuted     = Color(0xFF1A2A40);

  // Accents
  static const Color cyan   = Color(0xFF00D4F5);
  static const Color teal   = Color(0xFF0CCFAD);
  static const Color violet = Color(0xFF7C3AED);
  static const Color pink   = Color(0xFFD946EF);

  // Buttons
  static const Color send      = Color(0xFF2563EB);
  static const Color sendHover = Color(0xFF1D4ED8);

  // Status
  static const Color error   = Color(0xFFEF4444);
  static const Color success = Color(0xFF10B981);

  // User accent
  static const Color userAccent = Color(0xFF818CF8);
}

class AppTheme {
  static ThemeData get dark {
    return ThemeData(
      brightness: Brightness.dark,
      scaffoldBackgroundColor: AppColors.bg,
      colorScheme: const ColorScheme.dark(
        primary: AppColors.cyan,
        secondary: AppColors.teal,
        surface: AppColors.surface,
        error: AppColors.error,
      ),
      fontFamily: 'Segoe UI',
      textTheme: const TextTheme(
        bodyLarge: TextStyle(color: AppColors.textPrimary, fontSize: 14),
        bodyMedium: TextStyle(color: AppColors.textPrimary, fontSize: 12),
        bodySmall: TextStyle(color: AppColors.textSecondary, fontSize: 10),
        titleLarge: TextStyle(
          color: AppColors.textPrimary,
          fontSize: 16,
          fontWeight: FontWeight.bold,
        ),
        titleMedium: TextStyle(
          color: AppColors.textPrimary,
          fontSize: 14,
          fontWeight: FontWeight.bold,
        ),
        labelSmall: TextStyle(color: AppColors.textMuted, fontSize: 9),
      ),
      iconTheme: const IconThemeData(color: AppColors.textSecondary),
      dividerColor: AppColors.border,
      cardColor: AppColors.surface,
    );
  }
}
