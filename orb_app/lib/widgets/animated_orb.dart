// ── Animated Orb – Siri-style fluid wave with blue/yellow palette ───────────

import 'dart:math';
import 'dart:ui' as ui;
import 'package:flutter/material.dart';

enum OrbState { idle, listening, thinking, speaking }

class AnimatedOrb extends StatefulWidget {
  final VoidCallback onTap;
  final OrbState state;
  final double size;

  const AnimatedOrb({
    super.key,
    required this.onTap,
    this.state = OrbState.idle,
    this.size = 90,
  });

  @override
  State<AnimatedOrb> createState() => _AnimatedOrbState();
}

class _AnimatedOrbState extends State<AnimatedOrb>
    with SingleTickerProviderStateMixin {
  late AnimationController _controller;

  @override
  void initState() {
    super.initState();
    _controller = AnimationController(
      vsync: this,
      duration: const Duration(seconds: 120),
    )..repeat();
  }

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return MouseRegion(
      cursor: SystemMouseCursors.click,
      child: GestureDetector(
        onTap: widget.onTap,
        child: AnimatedBuilder(
          animation: _controller,
          builder: (context, child) {
            return CustomPaint(
              size: Size(widget.size, widget.size),
              painter: _SiriOrbPainter(
                phase: _controller.value * 2 * pi * 20,
                state: widget.state,
              ),
            );
          },
        ),
      ),
    );
  }
}

class _SiriOrbPainter extends CustomPainter {
  final double phase;
  final OrbState state;

  _SiriOrbPainter({required this.phase, required this.state});

  @override
  void paint(Canvas canvas, Size size) {
    final cx = size.width / 2;
    final cy = size.height / 2;
    final radius = size.width * 0.38;

    // ── 1. BACKGROUND GLOW (Ambient Light) ──────────────────────────────
    // A soft, wide ambient glow behind the sphere that pulses based on state.
    final double speed;
    final double scale;
    final List<Color> glowColors;
    final List<Color> coreColors;

    switch (state) {
      case OrbState.idle:
        speed = 0.5;
        scale = 1.0;
        glowColors = [
          const Color(0xFF6366F1).withValues(alpha: 0.22), // Indigo
          const Color(0xFF3B82F6).withValues(alpha: 0.12), // Blue
          Colors.transparent,
        ];
        coreColors = [
          const Color(0xFF4F46E5), // Deep Indigo
          const Color(0xFF3B82F6), // Blue
          const Color(0xFF06B6D4), // Cyan
        ];
        break;
      case OrbState.listening:
        speed = 1.8;
        scale = 1.15;
        glowColors = [
          const Color(0xFF10B981).withValues(alpha: 0.32), // Emerald
          const Color(0xFF06B6D4).withValues(alpha: 0.18), // Cyan
          Colors.transparent,
        ];
        coreColors = [
          const Color(0xFF10B981), // Emerald
          const Color(0xFF34D399), // Mint
          const Color(0xFFFBBF24), // Amber
        ];
        break;
      case OrbState.thinking:
        speed = 1.0;
        scale = 1.05;
        glowColors = [
          const Color(0xFF8B5CF6).withValues(alpha: 0.28), // Purple
          const Color(0xFFEC4899).withValues(alpha: 0.12), // Pink
          Colors.transparent,
        ];
        coreColors = [
          const Color(0xFF7C3AED), // Violet
          const Color(0xFFD946EF), // Fuchsia
          const Color(0xFFF59E0B), // Amber
        ];
        break;
      case OrbState.speaking:
        speed = 2.2;
        scale = 1.2;
        glowColors = [
          const Color(0xFFEF4444).withValues(alpha: 0.32), // Red
          const Color(0xFFF97316).withValues(alpha: 0.18), // Orange
          Colors.transparent,
        ];
        coreColors = [
          const Color(0xFFEF4444), // Red
          const Color(0xFFF97316), // Orange
          const Color(0xFFEC4899), // Pink
        ];
        break;
    }

    final t = phase * speed;
    final pulse = 1.0 + 0.05 * sin(t * 2.0);

    // Draw background glow
    final glowPaint = Paint()
      ..shader = ui.Gradient.radial(
        Offset(cx, cy),
        radius * 2.2 * scale * pulse,
        glowColors,
        [0.0, 0.5, 1.0],
      );
    canvas.drawCircle(Offset(cx, cy), radius * 2.2 * scale * pulse, glowPaint);

    // ── 2. OUTER RING (Cybernetic / Glass Rim) ──────────────────────────
    // A delicate outer orbital ring that spins and fades.
    final ringPaint = Paint()
      ..style = PaintingStyle.stroke
      ..strokeWidth = 1.0
      ..shader = ui.Gradient.sweep(
        Offset(cx, cy),
        [
          Colors.white.withValues(alpha: 0.0),
          coreColors[0].withValues(alpha: 0.4),
          coreColors[1].withValues(alpha: 0.8),
          Colors.white.withValues(alpha: 0.2),
          Colors.white.withValues(alpha: 0.0),
        ],
        [0.0, 0.25, 0.5, 0.75, 1.0],
      );
    canvas.save();
    canvas.translate(cx, cy);
    canvas.rotate(t * 0.5);
    canvas.drawCircle(Offset.zero, radius * 1.15 * scale, ringPaint);
    canvas.restore();

    // ── 3. PLASMA CORE (Morphing blobs with screen blending) ───────────
    canvas.saveLayer(
      Rect.fromCircle(center: Offset(cx, cy), radius: radius * 1.5),
      Paint(),
    );

    // Base core boundary mask
    final corePath = Path()..addOval(Rect.fromCircle(center: Offset(cx, cy), radius: radius * scale));
    canvas.clipPath(corePath);

    // Draw deep background core
    final baseBgPaint = Paint()
      ..shader = ui.Gradient.radial(
        Offset(cx, cy),
        radius * 1.2 * scale,
        [
          const Color(0xFF0B0F19),
          const Color(0xFF05070B),
        ],
      );
    canvas.drawRect(
      Rect.fromCenter(center: Offset(cx, cy), width: radius * 3, height: radius * 3),
      baseBgPaint,
    );

    // Layer multiple fluid plasma blobs
    final blobPaint = Paint()..blendMode = BlendMode.plus;

    // Blob 1: Large slow-shifting background nebula
    final p1 = _buildLiquidPath(cx, cy, radius * 0.9 * scale, t, 0.08, 4);
    blobPaint.shader = ui.Gradient.linear(
      Offset(cx - radius, cy - radius),
      Offset(cx + radius, cy + radius),
      [
        coreColors[0].withValues(alpha: 0.65),
        coreColors[1].withValues(alpha: 0.3),
      ],
    );
    canvas.drawPath(p1, blobPaint);

    // Blob 2: Medium faster counter-rotating blob
    final p2 = _buildLiquidPath(cx, cy, radius * 0.75 * scale, -t * 1.3 + 2.0, 0.12, 5);
    blobPaint.shader = ui.Gradient.radial(
      Offset(cx + sin(t) * radius * 0.3, cy + cos(t) * radius * 0.3),
      radius * 0.8 * scale,
      [
        coreColors[1].withValues(alpha: 0.7),
        coreColors[2].withValues(alpha: 0.2),
      ],
    );
    canvas.drawPath(p2, blobPaint);

    // Blob 3: Central high-intensity energy core
    final p3 = _buildLiquidPath(cx, cy, radius * 0.55 * scale, t * 2.2 + 4.0, 0.15, 3);
    blobPaint.shader = ui.Gradient.radial(
      Offset(cx, cy),
      radius * 0.5 * scale,
      [
        Colors.white.withValues(alpha: 0.95),
        coreColors[2].withValues(alpha: 0.8),
        coreColors[0].withValues(alpha: 0.0),
      ],
      [0.0, 0.6, 1.0],
    );
    canvas.drawPath(p3, blobPaint);

    canvas.restore(); // Restore layer

    // ── 4. GLASS REFRACTION & 3D GLOSS EFFECT ──────────────────────────
    // Rim highlight
    final rimPaint = Paint()
      ..style = PaintingStyle.stroke
      ..strokeWidth = 1.5
      ..shader = ui.Gradient.radial(
        Offset(cx - radius * 0.3, cy - radius * 0.3),
        radius * 1.2 * scale,
        [
          Colors.white.withValues(alpha: 0.5),
          Colors.white.withValues(alpha: 0.05),
          Colors.white.withValues(alpha: 0.2),
        ],
        [0.0, 0.8, 1.0],
      );
    canvas.drawCircle(Offset(cx, cy), radius * scale, rimPaint);

    // Top-left specular highlight (Shine)
    final shinePaint = Paint()
      ..shader = ui.Gradient.radial(
        Offset(cx - radius * 0.35 * scale, cy - radius * 0.4 * scale),
        radius * 0.55 * scale,
        [
          Colors.white.withValues(alpha: 0.55),
          Colors.white.withValues(alpha: 0.05),
          Colors.transparent,
        ],
        [0.0, 0.35, 1.0],
      );
    canvas.drawCircle(
      Offset(cx - radius * 0.35 * scale, cy - radius * 0.4 * scale),
      radius * 0.55 * scale,
      shinePaint,
    );

    // Bottom-right subtle reflection
    final reflectPaint = Paint()
      ..shader = ui.Gradient.radial(
        Offset(cx + radius * 0.45 * scale, cy + radius * 0.45 * scale),
        radius * 0.35 * scale,
        [
          Colors.white.withValues(alpha: 0.12),
          Colors.transparent,
        ],
      );
    canvas.drawCircle(
      Offset(cx + radius * 0.45 * scale, cy + radius * 0.45 * scale),
      radius * 0.35 * scale,
      reflectPaint,
    );
  }

  // Helper to build a smooth, morphing liquid blob path using math
  Path _buildLiquidPath(double cx, double cy, double baseRadius, double t, double amplitude, int numPoints) {
    final path = Path();
    const steps = 90;
    for (int i = 0; i <= steps; i++) {
      final angle = (i / steps) * 2 * pi;
      
      // Overlapping sine waves to create organic liquid deformation
      final wave1 = sin(angle * numPoints + t) * amplitude;
      final wave2 = cos(angle * (numPoints - 1) - t * 0.8) * (amplitude * 0.4);
      final wave3 = sin(angle * (numPoints + 2) + t * 1.5) * (amplitude * 0.2);
      
      final r = baseRadius * (1.0 + wave1 + wave2 + wave3);
      final x = cx + cos(angle) * r;
      final y = cy + sin(angle) * r;
      
      if (i == 0) {
        path.moveTo(x, y);
      } else {
        path.lineTo(x, y);
      }
    }
    path.close();
    return path;
  }

  @override
  bool shouldRepaint(covariant _SiriOrbPainter old) => true;
}
