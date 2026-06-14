export type AutomationResult = {
    success: boolean;
    action_completed: boolean;
    verification_passed: boolean;
    raw?: any;
};
export type UiaAction = {
    type: 'open_app';
    name: string;
} | {
    type: 'find_window';
    title: string;
} | {
    type: 'focus_window';
    title: string;
} | {
    type: 'click_element';
    selector: string;
} | {
    type: 'type_text';
    text: string;
} | {
    type: 'press_key';
    key: string;
} | {
    type: 'send_shortcut';
    keys: string;
} | {
    type: 'read_element';
    selector: string;
} | {
    type: 'wait_for_element';
    selector: string;
} | {
    type: 'verify_action';
    verification: string;
};
/**
 * Core dispatcher for UI Automation actions.
 * All actions are executed inside PowerShell using Windows UI Automation.
 */
export declare function runAutomationAction(action: UiaAction): Promise<AutomationResult>;
export declare function openApp(name: string): Promise<AutomationResult>;
export declare function findWindow(title: string): Promise<AutomationResult>;
export declare function focusWindow(title: string): Promise<AutomationResult>;
export declare function clickElement(selector: string): Promise<AutomationResult>;
export declare function typeText(text: string): Promise<AutomationResult>;
export declare function pressKey(key: string): Promise<AutomationResult>;
export declare function sendShortcut(keys: string): Promise<AutomationResult>;
export declare function readElement(selector: string): Promise<AutomationResult>;
export declare function waitForElement(selector: string): Promise<AutomationResult>;
export declare function verifyAction(verification: string): Promise<AutomationResult>;
//# sourceMappingURL=uiAutomation.d.ts.map