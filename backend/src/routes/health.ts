// ── Health check route ──────────────────────────────────────────────────────

import { Router } from 'express';
import { isOllamaOnline, isModelAvailable, MODEL_NAME } from '../services/ollama.js';
import type { HealthStatus } from '../types/messages.js';

const router = Router();

router.get('/health', async (_req, res) => {
  try {
    const online = await isOllamaOnline();

    if (!online) {
      const status: HealthStatus = {
        status: 'error',
        ollama: false,
        model: MODEL_NAME,
        message: 'Ollama is not reachable. Run: ollama serve',
      };
      res.status(503).json(status);
      return;
    }

    const modelReady = await isModelAvailable();
    const status: HealthStatus = {
      status: modelReady ? 'ok' : 'error',
      ollama: true,
      model: MODEL_NAME,
      message: modelReady
        ? `Online · ${MODEL_NAME}`
        : `Model not found. Run: ollama pull ${MODEL_NAME}`,
    };

    res.status(modelReady ? 200 : 503).json(status);
  } catch (err) {
    res.status(500).json({
      status: 'error',
      ollama: false,
      model: MODEL_NAME,
      message: String(err),
    });
  }
});

export default router;
