import { type AutomationResult } from './uiAutomation.js';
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
export declare function sendWhatsAppMessage(params: {
    contact: string;
    message: string;
    verifyText?: string;
}): Promise<AutomationResult>;
//# sourceMappingURL=whatsapp.d.ts.map