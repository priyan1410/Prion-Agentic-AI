// ── Chat route – SSE streaming proxy ────────────────────────────────────────
import { Router } from 'express';
import { streamChat } from '../services/ollama.js';
const router = Router();
router.post('/chat', async (req, res) => {
    const body = req.body;
    if (!body.messages || !Array.isArray(body.messages) || body.messages.length === 0) {
        res.status(400).json({ error: 'messages array is required' });
        return;
    }
    // Set up SSE headers
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders();
    try {
        for await (const chunk of streamChat(body.messages, body.model)) {
            const data = JSON.stringify({
                token: chunk.token,
                done: chunk.done,
                event: chunk.event,
                name: chunk.name,
                arguments: chunk.arguments,
                result: chunk.result,
            });
            res.write(`data: ${data}\n\n`);
            if (chunk.done)
                break;
        }
    }
    catch (err) {
        const errorData = JSON.stringify({
            token: '',
            done: true,
            error: String(err),
        });
        res.write(`data: ${errorData}\n\n`);
    }
    res.end();
});
export default router;
//# sourceMappingURL=chat.js.map