// ── Shared message types ────────────────────────────────────────────────────

export interface ChatMessage {
  role: 'user' | 'assistant' | 'system' | 'tool';
  content: string;
  name?: string;
  tool_calls?: any[];
}

export interface ChatRequest {
  messages: ChatMessage[];
  model?: string;
}

export interface StreamToken {
  token: string;
  done: boolean;
  event?: 'tool_call' | 'tool_result';
  name?: string;
  arguments?: string;
  result?: string;
}

export interface OllamaModel {
  name: string;
  size: number;
  digest: string;
  modified_at: string;
}

export interface HealthStatus {
  status: 'ok' | 'error';
  ollama: boolean;
  model: string;
  message?: string;
}

// ── Agent Planner types ─────────────────────────────────────────────────────

export interface PlanStep {
  intent: string;
  target?: string;
  value?: string | number;
  text?: string;
  key?: string;
  path?: string;
  source?: string;
  note: string;
}

export interface Plan {
  goal: string;
  steps: PlanStep[];
}

export interface PlanRequest {
  instruction: string;
  model?: string;
}
