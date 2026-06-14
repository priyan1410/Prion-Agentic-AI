export declare function searchBrowser(params: {
    query: string;
    engine?: 'duckduckgo' | 'google';
    verifyText?: string;
    maxChars?: number;
}): Promise<{
    success: boolean;
    action_completed: boolean;
    verification_passed: boolean;
    raw?: any;
}>;
//# sourceMappingURL=edge.d.ts.map