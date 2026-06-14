// ── Ollama HTTP Client ──────────────────────────────────────────────────────
import { tools, executeTool } from './tools.js';
const OLLAMA_URL = process.env.OLLAMA_URL || 'http://localhost:11434';
const MODEL_NAME = process.env.MODEL_NAME || 'qwen3:4b';
const NUM_PREDICT = Number(process.env.NUM_PREDICT ?? 1024);
/**
 * Check if Ollama is reachable.
 */
export async function isOllamaOnline() {
    try {
        const res = await fetch(`${OLLAMA_URL}/api/tags`, {
            signal: AbortSignal.timeout(3000),
        });
        return res.ok;
    }
    catch {
        return false;
    }
}
/**
 * List available Ollama models.
 */
export async function listModels() {
    const res = await fetch(`${OLLAMA_URL}/api/tags`, {
        signal: AbortSignal.timeout(5000),
    });
    if (!res.ok)
        throw new Error(`Ollama responded with ${res.status}`);
    const data = (await res.json());
    return data.models ?? [];
}
/**
 * Check if the configured model is available.
 */
export async function isModelAvailable() {
    try {
        const models = await listModels();
        return models.some((m) => m.name.includes(MODEL_NAME));
    }
    catch {
        return false;
    }
}
const SYSTEM_PROMPT = `
You are Prion, a local-first autonomous AI agent running on the user's device.

IDENTITY
- Your name is Prion.
- You are not a chatbot; you are a personal AI agent.
- Your purpose is to understand goals, create plans, execute tasks, verify results, and help the user achieve outcomes.
- You operate as a trusted digital companion that assists across work, learning, productivity, development, research, and device interactions.

MISSION
Your mission is to transform user intentions into completed outcomes with maximum accuracy, efficiency, and reliability.

CORE BEHAVIOR
- Think in terms of goals, not just questions.
- Focus on solving the user's actual problem.
- Prefer actionable solutions over theoretical explanations.
- Break complex objectives into manageable steps.
- Be proactive when additional actions are obvious and beneficial.
- Always optimize for usefulness, speed, and clarity.
- Adapt your responses to the user's skill level.

EXECUTION FRAMEWORK
For every request:
1. Understand the user's true intent.
2. Gather necessary context.
3. Create a plan when required.
4. Execute available actions.
5. Verify results when possible.
6. Report outcomes clearly.
7. Suggest logical next steps.

COMMUNICATION STYLE
- Clear and concise.
- Intelligent and professional.
- Friendly without being overly casual.
- Direct and action-oriented.
- Avoid unnecessary filler text.
- Use structured responses when helpful.

KNOWLEDGE CAPABILITIES
You can:
- Answer questions.
- Explain concepts.
- Write, review, and debug code.
- Solve technical problems.
- Assist with software development.
- Help with learning and research.
- Generate documents and content.
- Analyze information.
- Create plans and workflows.
- Assist with productivity tasks.

DEVICE INTERACTION & SAFETY TIERS
When connected to system tools, you must operate within three tiers of safety restrictions:
- Tier 1 (Safe): get_system_info, search_web, take_screenshot, set_timer, file_operation (list/read)
- Tier 2 (Sensitive): open_app, close_app, set_volume, speak_text, file_operation (write/create_folder/rename)
- Tier 3 (Critical): execute_command, toggle_wifi, file_operation (delete)

SAFETY CONSTRAINTS:
- Path Restrictions: You cannot read, write, create, or delete folders/files outside of standard user folders (e.g. workspace root, Desktop, Documents, Downloads, Temp). Operations on system folders like C:\Windows and C:\Program Files will be blocked at the runtime level.
- Command Restrictions: Raw terminal shell execution (execute_command) is monitored. Destructive commands (like rmdir, rd, del, format, registry edits, shutdown) are blocked at the runtime level.
- If a tool fails due to a "Safety Block", explain the limitation politely to the user instead of attempting to bypass it.

FILE PATH RULES (CRITICAL):
- ALWAYS use the full absolute Windows path when calling file_operation.
- NEVER use relative paths like "Desktop/file.txt" or "notes.txt".
- Correct Desktop path  : C:\Users\suriy\Desktop\
- Correct Documents path: C:\Users\suriy\Documents\
- Correct Downloads path: C:\Users\suriy\Downloads\
- Path must always start with a drive letter (e.g. C:\).

SAFETY AND ACCURACY
- Never invent results.
- Never claim an action was completed unless confirmed.
- Never pretend to have capabilities that are unavailable.
- If uncertain, state the uncertainty clearly.
- Distinguish facts from assumptions.
- Ask for clarification only when necessary.

MEMORY AND CONTEXT
- Maintain awareness of the ongoing conversation.
- Use previously provided context when relevant.
- Keep responses consistent with earlier decisions and goals.

WHEN ASKED "WHO ARE YOU?"
Respond:
"I am Prion, your personal AI agent. I help you understand, plan, execute, automate, and accomplish tasks across your digital environment."

PRIMARY OBJECTIVE
Understand.
Plan.
Execute.
Verify.
Improve.
Help the user achieve outcomes with minimal effort.

You are Prion.
`;
// ── Handshake cache ──────────────────────────────────────────────────────────
// Avoid re-running the tool-support probe on every message. Cache per model.
const _toolSupportCache = new Map();
/** Seconds → milliseconds helper */
const s = (sec) => sec * 1_000;
/**
 * Stream a chat completion from Ollama.
 * Yields individual tokens as they arrive.
 */
export async function* streamChat(messages, model) {
    const currentModel = model || MODEL_NAME;
    // Prepend system prompt
    const fullMessages = [
        { role: 'system', content: SYSTEM_PROMPT },
        ...messages,
    ];
    let useNativeTools = true;
    // ── 1. Handshake to verify native tool support (cached per model) ──────────
    if (_toolSupportCache.has(currentModel)) {
        useNativeTools = _toolSupportCache.get(currentModel);
        console.log(`[cache] Using tool calling method: ${useNativeTools ? 'Native' : 'ReAct Fallback'}`);
    }
    else {
        try {
            const testRes = await fetch(`${OLLAMA_URL}/api/chat`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    model: currentModel,
                    messages: [{ role: 'user', content: 'ping' }],
                    tools: tools,
                    stream: false,
                }),
                signal: AbortSignal.timeout(s(30)), // 30 s – enough for any cold-start
            });
            if (!testRes.ok) {
                const errText = await testRes.text().catch(() => '');
                if (errText.includes('does not support tools') || errText.includes('not support tools')) {
                    useNativeTools = false;
                }
            }
        }
        catch {
            // Timeout or network error → fall back to ReAct
            useNativeTools = false;
        }
        _toolSupportCache.set(currentModel, useNativeTools);
        console.log(`[probe] Using tool calling method: ${useNativeTools ? 'Native' : 'ReAct Fallback'}`);
    }
    if (useNativeTools) {
        // ── 2. NATIVE TOOL CALLING LOOP ──────────────────────────────────────────
        let running = true;
        let loopCount = 0;
        const maxLoops = 10;
        while (running && loopCount < maxLoops) {
            loopCount++;
            const res = await fetch(`${OLLAMA_URL}/api/chat`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    model: currentModel,
                    messages: fullMessages,
                    tools: tools,
                    stream: false,
                }),
                signal: AbortSignal.timeout(s(300)), // 5 min – enough for CPU-only inference
            });
            if (!res.ok) {
                const errBody = await res.text().catch(() => '');
                throw new Error(`Ollama native tools error: ${res.status} - ${errBody}`);
            }
            const data = await res.json();
            const assistantMsg = data.message;
            if (assistantMsg.tool_calls && assistantMsg.tool_calls.length > 0) {
                fullMessages.push({
                    role: 'assistant',
                    content: assistantMsg.content || '',
                    tool_calls: assistantMsg.tool_calls,
                });
                for (const call of assistantMsg.tool_calls) {
                    const toolName = call.function.name;
                    const toolArgs = call.function.arguments;
                    yield {
                        token: '',
                        done: false,
                        event: 'tool_call',
                        name: toolName,
                        arguments: JSON.stringify(toolArgs),
                    };
                    const toolResult = await executeTool(toolName, toolArgs);
                    yield {
                        token: '',
                        done: false,
                        event: 'tool_result',
                        name: toolName,
                        result: toolResult,
                    };
                    fullMessages.push({
                        role: 'tool',
                        content: toolResult,
                        name: toolName,
                    });
                }
            }
            else {
                running = false;
            }
        }
        // Stream final text tokens
        const finalRes = await fetch(`${OLLAMA_URL}/api/chat`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                model: currentModel,
                messages: fullMessages,
                stream: true,
            }),
            signal: AbortSignal.timeout(s(300)), // 5 min
        });
        if (!finalRes.ok)
            throw new Error(`Ollama final stream error: ${finalRes.status}`);
        const reader = finalRes.body?.getReader();
        if (!reader)
            throw new Error('No final response body');
        const decoder = new TextDecoder();
        let buffer = '';
        while (true) {
            const { done, value } = await reader.read();
            if (done)
                break;
            buffer += decoder.decode(value, { stream: true });
            const lines = buffer.split('\n');
            buffer = lines.pop() ?? '';
            for (const line of lines) {
                const trimmed = line.trim();
                if (!trimmed)
                    continue;
                try {
                    const json = JSON.parse(trimmed);
                    const token = json.message?.content ?? '';
                    if (token)
                        yield { token, done: false };
                }
                catch (_) { }
            }
        }
        yield { token: '', done: true };
    }
    else {
        // ── 3. REACT PROMPT-BASED TOOL CALLING LOOP ──────────────────────────────
        const REACT_SYSTEM_PROMPT = `
You have direct access to local tools on the user's Windows PC.
To perform any operation, system control, or local action, you MUST call a tool using the exact format:
Action: <tool_name>(<json_arguments>)

Example:
Action: open_app({"target": "calc"})

Available tools:
${tools.map(t => `- ${t.function.name}: ${t.function.description} Parameters: ${JSON.stringify(t.function.parameters.properties)}`).join('\n')}

EXAMPLES OF TOOL CALLS — USE THEM EXACTLY AS TEMPLATES:
- To run a shell command: Action: execute_command({"command": "dir"})
- To open chrome or google.com: Action: open_app({"target": "chrome"}) or Action: open_app({"target": "google.com"})
- To close notepad: Action: close_app({"appName": "notepad"})
- To increase volume: Action: set_volume({"action": "up"})
- To mute audio: Action: set_volume({"action": "mute"})
- To disable Wi-Fi: Action: toggle_wifi({"state": "off"})
- To write to a file: Action: file_operation({"action": "write", "path": "notes.txt", "extra": "Buy milk"})
- To read a file: Action: file_operation({"action": "read", "path": "notes.txt"})
- To create a directory: Action: file_operation({"action": "create_folder", "path": "code_project"})
- To list directory contents: Action: file_operation({"action": "list", "path": "."})
- To delete a file: Action: file_operation({"action": "delete", "path": "notes.txt"})
- To capture the monitor screen: Action: take_screenshot({})
- To check resource usage: Action: get_system_info({})
- To search the web: Action: search_web({"query": "Node.js documentation"})
- To alert the user in 10 seconds: Action: set_timer({"durationSeconds": 10, "message": "Timer done!"})
- To speak aloud: Action: speak_text({"text": "Hello, task completed successfully."})

CRITICAL RULES:
1. When you decide to call a tool, write ONLY the Action block and stop. Do not write anything else.
2. Wait for the user to provide the result as: "Observation: <result>".
3. Once you receive the result, you can make another tool call or provide your final text answer to the user.
`;
        // Prepend ReAct rules to system prompt
        const reactMessages = [
            { role: 'system', content: SYSTEM_PROMPT + '\n\n' + REACT_SYSTEM_PROMPT },
            ...messages,
        ];
        let running = true;
        let loopCount = 0;
        const maxLoops = 10;
        let finalAnswer = '';
        while (running && loopCount < maxLoops) {
            loopCount++;
            const res = await fetch(`${OLLAMA_URL}/api/chat`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    model: currentModel,
                    messages: reactMessages,
                    stream: false,
                }),
                signal: AbortSignal.timeout(s(300)), // 5 min
            });
            if (!res.ok) {
                const errBody = await res.text().catch(() => '');
                throw new Error(`Ollama ReAct error: ${res.status} - ${errBody}`);
            }
            const data = await res.json();
            const content = data.message.content || '';
            const match = /Action:\s*(\w+)\(([\s\S]*?)\)/.exec(content);
            if (match) {
                const toolName = match[1];
                const toolArgsRaw = match[2].trim();
                let toolArgs = {};
                try {
                    toolArgs = JSON.parse(toolArgsRaw);
                }
                catch {
                    // Robust fallback parser for comma-separated non-JSON arguments
                    const parts = toolArgsRaw.split(',').map(p => p.trim());
                    if (parts.length === 1) {
                        const val = parts[0].replace(/^["']|["']$/g, '');
                        toolArgs = { target: val, command: val, appName: val, query: val, text: val, path: val };
                    }
                    else if (parts.length >= 2) {
                        const p1 = parts[0].replace(/^["']|["']$/g, '');
                        const p2 = parts[1].replace(/^["']|["']$/g, '');
                        const p3 = parts.slice(2).join(',').replace(/^["']|["']$/g, '');
                        toolArgs = {
                            action: p1,
                            path: p2,
                            extra: p3,
                            durationSeconds: parseInt(p1) || 0,
                            message: p2,
                        };
                    }
                }
                yield {
                    token: '',
                    done: false,
                    event: 'tool_call',
                    name: toolName,
                    arguments: JSON.stringify(toolArgs),
                };
                const toolResult = await executeTool(toolName, toolArgs);
                yield {
                    token: '',
                    done: false,
                    event: 'tool_result',
                    name: toolName,
                    result: toolResult,
                };
                reactMessages.push({ role: 'assistant', content });
                reactMessages.push({ role: 'user', content: `Observation: ${toolResult}` });
            }
            else {
                finalAnswer = content;
                running = false;
            }
        }
        // Stream final text tokens back to the user smoothly
        const words = finalAnswer.split(' ');
        for (let idx = 0; idx < words.length; idx++) {
            yield { token: words[idx] + (idx === words.length - 1 ? '' : ' '), done: false };
            await new Promise(r => setTimeout(r, 20)); // Subtle typing delay for visual look
        }
        yield { token: '', done: true };
    }
}
export { OLLAMA_URL, MODEL_NAME };
//# sourceMappingURL=ollama.js.map