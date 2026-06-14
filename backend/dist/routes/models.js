// ── Models route ────────────────────────────────────────────────────────────
import { Router } from 'express';
import { listModels } from '../services/ollama.js';
const router = Router();
router.get('/models', async (_req, res) => {
    try {
        const models = await listModels();
        res.json({ models });
    }
    catch (err) {
        res.status(502).json({
            error: 'Failed to fetch models from Ollama',
            message: String(err),
        });
    }
});
export default router;
//# sourceMappingURL=models.js.map