import { openApp, focusWindow, sendShortcut, typeText, pressKey, waitForElement, readElement } from './uiAutomation.js';

export async function searchBrowser(params: {
    query: string;
    engine?: 'duckduckgo' | 'google';
    verifyText?: string;
    maxChars?: number;
}): Promise<{ success: boolean; action_completed: boolean; verification_passed: boolean; raw?: any }> {
    const { query, verifyText } = params;
    const engine = params.engine ?? 'duckduckgo';

    const searchUrl =
        engine === 'google'
            ? `https://www.google.com/search?q=${encodeURIComponent(query)}`
            : `https://duckduckgo.com/?q=${encodeURIComponent(query)}`;

    try {
        await openApp('edge');
        await focusWindow('Microsoft Edge');

        await sendShortcut('ctrl+l');
        await typeText(searchUrl);
        await pressKey('enter');

        // Wait for a result row or the query text to appear in the page.
        const gotQuery = await waitForElement(`name=${query}`);
        if (!gotQuery.action_completed) {
            return {
                success: false,
                action_completed: false,
                verification_passed: false,
                raw: { error: 'Search page did not display the query text.' }
            };
        }

        const titleRes = await readElement(`name=${query}`);
        const pageText = titleRes?.raw?.text ?? '';
        const verification_passed = pageText.toString().length > 0;

        if (verifyText) {
            const found = pageText.toString().toLowerCase().includes(verifyText.toLowerCase());
            return {
                success: found,
                action_completed: gotQuery.action_completed,
                verification_passed: found,
                raw: { title: pageText, query, verifyText, found }
            };
        }

        return {
            success: verification_passed,
            action_completed: gotQuery.action_completed,
            verification_passed,
            raw: { title: pageText, query }
        };
    } catch (e: any) {
        return {
            success: false,
            action_completed: false,
            verification_passed: false,
            raw: { error: e?.message || String(e) }
        };
    }
}

