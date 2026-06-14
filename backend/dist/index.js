// ── Orb Assistant Backend – Express Server ──────────────────────────────────
import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import healthRouter from './routes/health.js';
import modelsRouter from './routes/models.js';
import chatRouter from './routes/chat.js';
import planRouter from './routes/plan.js';
import { OLLAMA_URL, MODEL_NAME } from './services/ollama.js';
const PORT = parseInt(process.env.PORT || '3939', 10);
const app = express();
// ── Middleware ───────────────────────────────────────────────────────────────
app.use(cors());
app.use(express.json());
// ── Routes ──────────────────────────────────────────────────────────────────
app.use('/api', healthRouter);
app.use('/api', modelsRouter);
app.use('/api', chatRouter);
app.use('/api', planRouter);
// ── Root info ───────────────────────────────────────────────────────────────
app.get('/', (_req, res) => {
    res.json({
        name: 'Orb Assistant Backend',
        version: '1.0.0',
        ollama: OLLAMA_URL,
        model: MODEL_NAME,
        endpoints: {
            health: '/api/health',
            models: '/api/models',
            chat: 'POST /api/chat',
            plan: 'POST /api/plan',
        },
    });
});
// ── Start ───────────────────────────────────────────────────────────────────
app.listen(PORT, () => {
    console.log('');
    console.log('╔══════════════════════════════════════╗');
    console.log('║    Orb Assistant Backend Running     ║');
    console.log('╚══════════════════════════════════════╝');
    console.log(`  Port     : ${PORT}`);
    console.log(`  Ollama   : ${OLLAMA_URL}`);
    console.log(`  Model    : ${MODEL_NAME}`);
    console.log(`  Health   : http://localhost:${PORT}/api/health`);
    console.log('');
});
//# sourceMappingURL=index.js.map