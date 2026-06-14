import { Router } from 'express';
import { generatePlan } from '../agents/plannerAgent.js';
import { executePlan } from '../agents/executorAgent.js';
import type { PlanRequest } from '../types/messages.js';

const router = Router();

router.post('/execute', async (req, res) => {
    const body = req.body as PlanRequest;

    if (!body.instruction || typeof body.instruction !== 'string' || body.instruction.trim() === '') {
        res.status(400).json({ error: '"instruction" string field is required.' });
        return;
    }

    try {
        const plan = await generatePlan(body.instruction.trim(), body.model);
        const executionResult = await executePlan(plan);
        res.json(executionResult);
    } catch (err: any) {
        console.error('[/api/execute] Error:', err.message || err);
        res.status(500).json({ error: err.message || String(err) });
    }
});

export default router;
