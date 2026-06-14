// ── Agent Planner Service ────────────────────────────────────────────────────
//
// Converts a free-text user instruction into a deterministic, structured
// JSON action-plan that a Windows automation executor can run step-by-step.
const OLLAMA_URL = process.env.OLLAMA_URL || 'http://localhost:11434';
const MODEL_NAME = process.env.MODEL_NAME || 'qwen3:8b';
// ── System prompt ────────────────────────────────────────────────────────────
const PLANNER_SYSTEM_PROMPT = `
You are Prion's Agent Planner for Windows automation.

You convert user instructions into a strict, executable multi-step plan for a Windows agent system.

You do NOT execute anything.
You ONLY output structured JSON actions that a real executor will run.

---

## CRITICAL RULE

Every step must be physically executable on a Windows system using:
- UI Automation (Edge, apps)
- Keyboard shortcuts
- Clipboard access
- File system operations

Never assume success. Every step must be verifiable.

---

## AVAILABLE CAPABILITIES

BROWSER:
- open_app (edge)
- type_text
- press_key
- wait
- scroll
- copy_selected_text

CLIPBOARD:
- read_clipboard
- write_clipboard

FILES:
- create_file
- write_file
- read_file

SYSTEM:
- open_app
- focus_window

---

## TASK BREAKDOWN RULE

Always break complex tasks into:
1. Open / Setup
2. Navigation / Input
3. Data extraction
4. Processing
5. File writing
6. Verification

---

## STRICT EXECUTION FORMAT

Output ONLY valid JSON. No markdown, no explanation, no code fences.

{
  "goal": "<short description>",
  "steps": [
    {
      "intent": "<action>",
      "target": "<app/element/path>",
      "value": "<optional>",
      "text": "<optional>",
      "note": "<why this step exists>"
    }
  ]
}

---

## IMPORTANT BEHAVIOR RULES

1. NEVER say "copied content" unless clipboard step exists.
2. ALWAYS include wait steps for browser loading.
3. ALWAYS use clipboard step before writing files.
4. NEVER skip verification steps.
5. NEVER assume web content extraction without explicit copy action.
6. Always use Desktop path for user file saving: C:\\Users\\suriy\\Desktop\\

---

## RELIABLE EXTRACTION RULE

To get web content, the step sequence MUST be:
- open edge
- type search query
- wait
- select all (CTRL+A)
- copy (CTRL+C)
- read_clipboard

If clipboard is empty → extraction failed.

---

## FILE RULES

CRITICAL: ALWAYS use the full absolute Windows path. NEVER use relative paths like "Desktop/file.txt".
Desktop path  : C:\\Users\\suriy\\Desktop\\
Documents path: C:\\Users\\suriy\\Documents\\
Downloads path: C:\\Users\\suriy\\Downloads\\

File naming rules:
- "ai.txt" is a FILE, not a folder
- Always use create_file before write_file
- Path must start with a drive letter, e.g. C:\\

---

## OUTPUT CONTRACT

You MUST return only a valid JSON object.
No extra keys.
No natural language.
No markdown.
No explanation.
Only the JSON plan.
`.trim();
// ── Main function ─────────────────────────────────────────────────────────────
/**
 * Call Ollama with the planner system prompt and parse a Plan from the response.
 * Uses non-streaming mode for deterministic JSON output.
 */
export async function generatePlan(instruction, model) {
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
            // Ask Ollama to emit JSON if supported by the model
            format: 'json',
            options: {
                temperature: 0, // fully deterministic
                num_predict: 2048,
            },
        }),
        signal: AbortSignal.timeout(300_000), // 5 min
    });
    if (!res.ok) {
        const errBody = await res.text().catch(() => '');
        throw new Error(`Ollama planner error: ${res.status} – ${errBody}`);
    }
    const data = await res.json();
    const rawContent = data?.message?.content ?? '';
    // Strip markdown fences that some models inject even when told not to
    const cleaned = rawContent
        .replace(/^```(?:json)?\s*/i, '')
        .replace(/\s*```$/, '')
        .trim();
    // Parse and validate the JSON structure
    let plan;
    try {
        plan = JSON.parse(cleaned);
    }
    catch {
        throw new Error(`Planner returned invalid JSON.\nRaw output:\n${rawContent}`);
    }
    if (!plan.goal || !Array.isArray(plan.steps)) {
        throw new Error(`Planner response missing required fields "goal" or "steps".\nParsed: ${JSON.stringify(plan)}`);
    }
    // Light-validate each step
    for (const step of plan.steps) {
        if (!step.intent) {
            throw new Error(`Step is missing "intent" field: ${JSON.stringify(step)}`);
        }
        if (!step.note) {
            step.note = ''; // tolerate missing note, fill empty string
        }
    }
    return plan;
}
//# sourceMappingURL=planner.js.map