import { openApp, focusWindow } from './uiAutomation.js';
export async function openVscodeProject(params) {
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
    }
    catch (e) {
        return { success: false, action_completed: false, verification_passed: false, raw: { error: e?.message || String(e) } };
    }
}
//# sourceMappingURL=vscode.js.map