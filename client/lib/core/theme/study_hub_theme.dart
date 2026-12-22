import 'package:google_fonts/google_fonts.dart';
import 'package:material_ui/material_ui.dart';

/// Handcrafted warm palette extracted from the StudyHub floorplan concept art.
/// Strictly avoids dark neon gradients and generic SaaS card clutter.
class StudyHubColors {
  static const Color paper = Color(0xFFFAF6F0);
  static const Color card = Color(0xFFF2E9DC);
  static const Color cardElevated = Color(0xFFFFFCF7);
  static const Color border = Color(0xFFDDD2C2);
  static const Color ink = Color(0xFF2C302E);
  static const Color inkMuted = Color(0xFF6B6E6B);

  static const Color studySlate = Color(0xFF3B6E8C);
  static const Color sage = Color(0xFF5D8A66);
  static const Color terracotta = Color(0xFFD98245);
  static const Color mustard = Color(0xFFE0B24C);
  static const Color danger = Color(0xFFC44E48);
}

class StudyHubTheme {
  static ThemeData light() {
    final base = ThemeData(
      useMaterial3: true,
      scaffoldBackgroundColor: StudyHubColors.paper,
      colorScheme: const ColorScheme.light(
        primary: StudyHubColors.studySlate,
        secondary: StudyHubColors.terracotta,
        tertiary: StudyHubColors.sage,
        surface: StudyHubColors.cardElevated,
        onSurface: StudyHubColors.ink,
        error: StudyHubColors.danger,
      ),
    );

    final uiFontFamily = GoogleFonts.plusJakartaSans().fontFamily;
    final textTheme = base.textTheme.apply(
      fontFamily: uiFontFamily,
      bodyColor: StudyHubColors.ink,
      displayColor: StudyHubColors.ink,
    );

    return base.copyWith(
      textTheme: textTheme,
      cardTheme: CardThemeData(
        color: StudyHubColors.cardElevated,
        elevation: 0,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(14),
          side: const BorderSide(color: StudyHubColors.border, width: 1.5),
        ),
      ),
      elevatedButtonTheme: ElevatedButtonThemeData(
        style: ElevatedButton.styleFrom(
          backgroundColor: StudyHubColors.studySlate,
          foregroundColor: StudyHubColors.cardElevated,
          elevation: 0,
          padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 14),
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(12),
          ),
        ),
      ),
      inputDecorationTheme: InputDecorationTheme(
        filled: true,
        fillColor: StudyHubColors.cardElevated,
        border: OutlineInputBorder(
          borderRadius: BorderRadius.circular(12),
          borderSide: const BorderSide(color: StudyHubColors.border, width: 1.5),
        ),
        enabledBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(12),
          borderSide: const BorderSide(color: StudyHubColors.border, width: 1.5),
        ),
        focusedBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(12),
          borderSide: const BorderSide(color: StudyHubColors.studySlate, width: 1.8),
        ),
      ),
    );
  }

  static TextStyle timerTextStyle({double fontSize = 16, Color? color}) {
    return GoogleFonts.jetBrainsMono(
      fontSize: fontSize,
      fontWeight: FontWeight.w600,
      color: color ?? StudyHubColors.ink,
      fontFeatures: const [FontFeature.tabularFigures()],
    );
  }
}
