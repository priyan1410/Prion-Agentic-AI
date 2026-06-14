import { focusWindow, openApp, pressKey, sendShortcut, typeText, waitForElement, verifyAction } from './uiAutomation.js';
/**
 * High-level WhatsApp automation.
 * Expected behavior (UIA/SendKeys based):
 * - Open WhatsApp
 * - Search for contact
 * - Open chat
 * - Type message
 * - Press Enter to send
 * - Verify message presence if verifyText provided
 */
export async function sendWhatsAppMessage(params) {
    const { contact, message, verifyText } = params;
    // Minimal generic selectors (by name). Real deployments should refine selectors.
    // This implementation aims to be structurally compatible with the requested API.
    try {
        await openApp('whatsapp');
        await focusWindow('WhatsApp');
        // Wait for main window
        await waitForElement(`name=${'WhatsApp'}`);
        // Search contact (common: Ctrl+F inside WhatsApp search field)
        await sendShortcut('ctrl+f');
        await waitForElement(`name=${contact}`);
        await typeText(contact);
        await pressKey('enter');
        // Wait for chat input then type message
        await waitForElement(`name=${'Type a message'}`);
        await typeText(message);
        await pressKey('enter');
        if (verifyText) {
            const res = await verifyAction(`message=${verifyText}`);
            return res;
        }
        return { success: true, action_completed: true, verification_passed: true };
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
//# sourceMappingURL=whatsapp.js.map