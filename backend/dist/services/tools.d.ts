/**
 * Validate if a file operation path is safe (inside workspace or user desktop/docs/temp, outside System dirs).
 */
export declare function isPathSafe(targetPath: string, action: string): boolean;
/**
 * Validate if a terminal command is safe (does not contain system commands, formatting, deletes, registry writes).
 */
export declare function isCommandSafe(command: string): boolean;
/**
 * Expand shorthand folder names the LLM commonly outputs into real absolute paths.
 *
 * Examples:
 *   "Desktop/notes.txt"           → C:\Users\suriy\Desktop\notes.txt
 *   "Documents/report.docx"       → C:\Users\suriy\Documents\report.docx
 *   "Downloads/file.zip"          → C:\Users\suriy\Downloads\file.zip
 *   "C:\Users\suriy\Desktop\a.txt" → unchanged (already absolute)
 *   "./local.txt"                 → resolved relative to cwd
 */
export declare function resolveFriendlyPath(rawPath: string): string;
export interface ToolDefinition {
    type: 'function';
    function: {
        name: string;
        description: string;
        parameters: {
            type: 'object';
            properties: Record<string, any>;
            required?: string[];
        };
    };
}
export declare const tools: ToolDefinition[];
/**
 * Main dispatcher to run requested tools.
 */
export declare function executeTool(name: string, args: Record<string, any>): Promise<string>;
//# sourceMappingURL=tools.d.ts.map