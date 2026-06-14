// ── Plan route – Agent Planner endpoint ─────────────────────────────────────
//
// POST /api/plan
// Body: { "instruction": "...", "model"?: "..." }
// Returns: { "goal": "...", "steps": [...] }

import { Router } from 'express';
import { generatePlan } from '../services/planner.js';
import type { PlanRequest } from '../types/messages.js';

const router = Router();

router.post('/plan', async (req, res) => {
  const body = req.body as PlanRequest;

  if (!body.instruction || typeof body.instruction !== 'string' || body.instruction.trim() === '') {
    res.status(400).json({ error: '"instruction" string field is required.' });
    return;
  }

  try {
    const plan = await generatePlan(body.instruction.trim(), body.model);
    res.json(plan);
  } catch (err: any) {
    console.error('[/api/plan] Error:', err.message);
    res.status(500).json({ error: err.message || String(err) });
  }
});

export default router;
