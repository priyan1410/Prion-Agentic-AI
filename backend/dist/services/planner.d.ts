import type { Plan } from '../types/messages.js';
/**
 * Call Ollama with the planner system prompt and parse a Plan from the response.
 * Uses non-streaming mode for deterministic JSON output.
 */
export declare function generatePlan(instruction: string, model?: string): Promise<Plan>;
//# sourceMappingURL=planner.d.ts.map