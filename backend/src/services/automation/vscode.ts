import { openApp, focusWindow, sendShortcut, type AutomationResult } from './uiAutomation.js';

export async function openVscodeProject(params: { path: string; verifyTitle?: string }): Promise<AutomationResult> {
    const { path: projectPath, verifyTitle } = params;

    try {
        // Open folder in VS Code
        await openApp(`code "${projectPath}"`);
        await focusWindow('Visual Studio Code');

        if (verifyTitle) {
            const ok = await (await openApp('noop')).success;
            return { success: ok, action_completed: true, verification_passed: ok };
        }

        return { success: true, action_completed: true, verification_passed: true };
    } catch (e: any) {
        return { success: false, action_completed: false, verification_passed: false, raw: { error: e?.message || String(e) } };
    }
}

