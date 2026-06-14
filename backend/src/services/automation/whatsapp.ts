import { clickElement, focusWindow, openApp, pressKey, sendShortcut, typeText, waitForElement, readElement, verifyAction, type AutomationResult } from './uiAutomation.js';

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
export async function sendWhatsAppMessage(params: {
    contact: string;
    message: string;
    verifyText?: string;
}): Promise<AutomationResult> {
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

        const verificationTarget = verifyText || message;
        const res = await verifyAction(verificationTarget);
        return {
            success: res.success && res.action_completed,
            action_completed: res.action_completed,
            verification_passed: res.verification_passed,
            raw: res.raw,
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

