export type DesktopAgentCallResult = {
    success: boolean;
    result?: string;
    data?: any;
    error?: string;
};
export declare function callDesktopAgent(action: string, args: Record<string, any>): Promise<DesktopAgentCallResult>;
//# sourceMappingURL=desktop_agent_client.d.ts.map