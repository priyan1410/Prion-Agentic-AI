const AGENT_PORT = process.env.DESKTOP_AGENT_PORT ? Number(process.env.DESKTOP_AGENT_PORT) : 51234;
const AGENT_HOST = process.env.DESKTOP_AGENT_HOST || '127.0.0.1';
function buildUrl(path) {
    return `http://${AGENT_HOST}:${AGENT_PORT}${path}`;
}
async function postJson(path, body) {
    const res = await fetch(buildUrl(path), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(120_000),
    });
    const text = await res.text();
    let json = undefined;
    try {
        json = JSON.parse(text);
    }
    catch {
        // keep raw text
    }
    if (!res.ok) {
        const msg = (json && (json.error || json.message)) || text || `Desktop agent error ${res.status}`;
        throw new Error(msg);
    }
    return (json ?? text);
}
export async function callDesktopAgent(action, args) {
    return postJson('/api/agent-call', { action, args });
}
//# sourceMappingURL=desktop_agent_client.js.map