import { openApp, focusWindow, sendShortcut, typeText, pressKey, waitForElement, readElement } from './uiAutomation.js';
export async function searchBrowser(params) {
    const { query, verifyText } = params;
    const engine = params.engine ?? 'duckduckgo';
    const searchUrl = engine === 'google'
        ? `https://www.google.com/search?q=${encodeURIComponent(query)}`
        : `https://duckduckgo.com/?q=${encodeURIComponent(query)}`;
    try {
        await openApp('edge');
        await focusWindow('Microsoft Edge');
        await sendShortcut('ctrl+l');
        await typeText(searchUrl);
        await pressKey('enter');
        // Wait for something containing query (best-effort)
        await waitForElement(`name=${query}`);
        // Best-effort read
        const titleRes = await readElement(`name=${query}`);
        const verification_passed = verifyText ? Boolean(titleRes?.raw?.text) : true;
        return {
            success: true,
            action_completed: true,
            verification_passed,
            raw: { title: titleRes?.raw?.text ?? titleRes }
        };
    }
    catch (e) {
        return {
            success: false,
            action_completed: false,
            verification_passed: false,
            raw: { error: e?.message || String(e) }
        };
    }
}
//# sourceMappingURL=edge.js.map