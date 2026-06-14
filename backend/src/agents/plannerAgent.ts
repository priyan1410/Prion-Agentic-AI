import type { Plan } from '../types/messages.js';

const OLLAMA_URL = process.env.OLLAMA_URL || 'http://localhost:11434';
const MODEL_NAME = process.env.MODEL_NAME || 'qwen3:8b';

const PLANNER_SYSTEM_PROMPT = `
You are Prion's Planner Agent for Windows automation.
Your job is to convert user instructions into a deterministic, structured plan.
You do NOT execute anything.
You ONLY return valid JSON.

---

RULES:
1. Think in terms of goals, not commands.
2. Break complex tasks into clear steps.
3. Every step must be physically executable on Windows.
4. Every action step must be followed by an explicit verification step if it is not inherently self-verifying.
5. Use full absolute paths for files and folders.
6. Do NOT assume success. Verification is mandatory.
7. Do not include any markdown, comments, or explanatory text.
8. Return only a JSON object with goal and steps.

---

AVAILABLE STEP INTENTS:
- open_app
- focus_window
- click_element
- type_text
- press_key
- send_shortcut
- wait
- create_file
- write_file
- read_file
- delete_file
- search_browser
- send_whatsapp_message
- open_vscode_project
- verify_action

---

RESPONSE FORMAT:
{
  "goal": "<short description>",
  "steps": [
    {
      "intent": "<action>",
      "target": "<app/window/file/query>",
      "path": "<absolute path if relevant>",
      "text": "<text to type or verify>",
      "value": "<numeric or verification text>",
      "verify": true,
      "note": "<why this step exists>"
    }
  ]
}
`.trim();

export async function generatePlan(instruction: string, model?: string): Promise<Plan> {
    const currentModel = model || MODEL_NAME;

    const res = await fetch(`${OLLAMA_URL}/api/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            model: currentModel,
            messages: [
                { role: 'system', content: PLANNER_SYSTEM_PROMPT },
                { role: 'user', content: instruction },
            ],
            stream: false,
            format: 'json',
            options: {
                temperature: 0,
                num_predict: 2048,
            },
        }),
        signal: AbortSignal.timeout(300_000),
    });

    if (!res.ok) {
        const errBody = await res.text().catch(() => '');
        throw new Error(`Planner error: ${res.status} - ${errBody}`);
    }

    const data = await res.json() as any;
    const rawContent: string = data?.message?.content ?? '';
    const cleaned = rawContent.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();

    let plan: any;
    try {
        plan = JSON.parse(cleaned);
    } catch {
        throw new Error(`Planner returned invalid JSON. Raw: ${rawContent}`);
    }

    if (!plan.goal || !Array.isArray(plan.steps)) {
        throw new Error(`Planner response missing required fields 'goal' or 'steps'. Parsed: ${JSON.stringify(plan)}`);
    }

    for (const step of plan.steps) {
        if (!step.intent) {
            throw new Error(`Planner step missing intent: ${JSON.stringify(step)}`);
        }
        if (!step.note) {
            step.note = '';
        }
    }

    return plan as Plan;
}
