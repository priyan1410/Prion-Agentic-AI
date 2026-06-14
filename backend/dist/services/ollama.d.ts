import type { ChatMessage, OllamaModel } from '../types/messages.js';
declare const OLLAMA_URL: string;
declare const MODEL_NAME: string;
/**
 * Check if Ollama is reachable.
 */
export declare function isOllamaOnline(): Promise<boolean>;
/**
 * List available Ollama models.
 */
export declare function listModels(): Promise<OllamaModel[]>;
/**
 * Check if the configured model is available.
 */
export declare function isModelAvailable(): Promise<boolean>;
/**
 * Stream a chat completion from Ollama.
 * Yields individual tokens as they arrive.
 */
export declare function streamChat(messages: ChatMessage[], model?: string): AsyncGenerator<{
    token: string;
    done: boolean;
    event?: 'tool_call' | 'tool_result';
    name?: string;
    arguments?: string;
    result?: string;
}>;
export { OLLAMA_URL, MODEL_NAME };
//# sourceMappingURL=ollama.d.ts.map