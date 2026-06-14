import type { Plan, PlanStep } from '../types/messages.js';
import { executeTool } from '../services/tools.js';
import { searchBrowser } from '../services/automation/edge.js';
import { sendWhatsAppMessage } from '../services/automation/whatsapp.js';
import { logStepExecution, logTaskSummary } from '../services/logger.js';
import {
    initializeWorldState,
    setCurrentStep,
    recordRunningApp,
    recordOpenWindow,
    recordFileCreated,
    recordFileDeleted,
    recordFailure,
    recordRecovery,
    snapshotWorldState,
} from '../core/worldState.js';
import {
    verifyAppOpen,
    verifyWindowOpen,
    verifyFileCreated,
    verifyFileDeleted,
    verifyActionResult,
} from './verifierAgent.js';
import { recoverFromAutomationFailure } from './recoveryAgent.js';
import { observeSystem } from './observerAgent.js';
import {
    openApp as automationOpenApp,
    focusWindow as automationFocusWindow,
    clickElement as automationClickElement,
    typeText as automationTypeText,
    pressKey as automationPressKey,
    sendShortcut as automationSendShortcut,
    waitForElement as automationWaitForElement,
    readElement as automationReadElement,
    verifyAction as automationVerifyAction,
} from '../services/automation/uiAutomation.js';

export interface ExecutionStepResult {
    step: PlanStep;
    index: number;
    startTime: string;
    endTime: string;
    success: boolean;
    verificationResult: boolean;
    recoveryAttempts: number;
    note: string;
    raw: any;
    recovery?: any;
}

export interface ExecutionResult {
    success: boolean;
    goal: string;
    plan: Plan;
    steps: ExecutionStepResult[];
    objective: string;
    worldState: ReturnType<typeof snapshotWorldState>;
    failures: ExecutionStepResult[];
    recoveries: number;
}

function parseToolResult(result: any): any {
    if (typeof result === 'string') {
        try {
            return JSON.parse(result);
        } catch {
            return { raw: result };
        }
    }
    return result;
}

function getVerificationHint(step: PlanStep) {
    return {
        appName: step.target || step.text || undefined,
        windowTitle: step.target || step.text || undefined,
        filePath: step.path || step.target || undefined,
        expectedText: step.value?.toString() || step.text || undefined,
    };
}

async function executeAction(step: PlanStep): Promise<{ result: any; success: boolean }> {
    const target = (step.target ?? step.path ?? step.value ?? step.text ?? '').toString();
    const text = step.text ?? step.value?.toString() ?? '';

    switch (step.intent) {
        case 'open_app': {
            const result = parseToolResult(await executeTool('open_app', { target }));
            if (result.success) recordRunningApp(target);
            return { result, success: result.success ?? false };
        }
        case 'focus_window': {
            const result = await automationFocusWindow(target);
            if (result.action_completed) recordOpenWindow(target);
            return { result, success: result.action_completed ?? false };
        }
        case 'click_element': {
            const result = await automationClickElement(target);
            return { result, success: result.action_completed ?? false };
        }
        case 'type_text': {
            const result = await automationTypeText(text);
            return { result, success: result.action_completed ?? false };
        }
        case 'press_key': {
            const result = await automationPressKey(target || text);
            return { result, success: result.action_completed ?? false };
        }
        case 'send_shortcut': {
            const result = await automationSendShortcut(target || text);
            return { result, success: result.action_completed ?? false };
        }
        case 'wait': {
            const duration = Number(step.value ?? 1500);
            await new Promise((resolve) => setTimeout(resolve, isNaN(duration) ? 1500 : duration));
            return { result: { success: true, action_completed: true, verification_passed: true }, success: true };
        }
        case 'search_browser': {
            const result = await searchBrowser({ query: target, verifyText: step.value?.toString() || undefined });
            return { result, success: result.action_completed ?? false };
        }
        case 'send_whatsapp_message': {
            const verifyText = step.value?.toString() || undefined;
            const result = await sendWhatsAppMessage({ contact: target, message: text, verifyText });
            return { result, success: result.action_completed ?? false };
        }
        case 'open_vscode_project': {
            const result = parseToolResult(await executeTool('open_vscode_project', { path: target, verifyTitle: step.value?.toString() }));
            return { result, success: result.success ?? false };
        }
        case 'create_file': {
            const pathArg = step.path ?? target;
            const result = parseToolResult(await executeTool('file_operation', { action: 'write', path: pathArg, extra: '' }));
            if (result.success) recordFileCreated(pathArg);
            return { result, success: Boolean(result.success) };
        }
        case 'write_file': {
            const pathArg = step.path ?? target;
            const contents = text;
            const result = parseToolResult(await executeTool('file_operation', { action: 'write', path: pathArg, extra: contents }));
            if (result.success) recordFileCreated(pathArg);
            return { result, success: Boolean(result.success) };
        }
        case 'read_file': {
            const pathArg = step.path ?? target;
            const result = parseToolResult(await executeTool('file_operation', { action: 'read', path: pathArg }));
            return { result, success: Boolean(!result.error) };
        }
        case 'delete_file': {
            const pathArg = step.path ?? target;
            const result = parseToolResult(await executeTool('file_operation', { action: 'delete', path: pathArg }));
            if (result.success) recordFileDeleted(pathArg);
            return { result, success: Boolean(result.success) };
        }
        case 'verify_action': {
            const result = await automationVerifyAction(text);
            return { result, success: result.action_completed ?? false };
        }
        default: {
            return {
                result: { success: false, action_completed: false, verification_passed: false, error: `Unsupported intent: ${step.intent}` },
                success: false,
            };
        }
    }
}

async function verifyStep(step: PlanStep, result: any): Promise<{ verified: boolean; reason: string; detail?: any }> {
    const target = (step.target ?? step.path ?? step.value ?? step.text ?? '').toString();
    const text = step.text ?? step.value?.toString() ?? '';

    switch (step.intent) {
        case 'open_app':
            return verifyAppOpen(target);
        case 'focus_window':
            return verifyWindowOpen(target);
        case 'create_file':
        case 'write_file':
            return verifyFileCreated(step.path ?? target);
        case 'delete_file':
            return verifyFileDeleted(step.path ?? target);
        case 'search_browser':
            return verifyActionResult(result, step.value?.toString() || step.text || target);
        case 'send_whatsapp_message':
            return verifyActionResult(result, step.value?.toString() || step.text || target);
        case 'open_vscode_project':
            return verifyWindowOpen(step.value?.toString() || target);
        case 'verify_action':
            return verifyActionResult(result, text);
        default:
            return {
                verified: result.verification_passed ?? result.success ?? false,
                reason: result.verification_passed
                    ? 'Step completed and verification passed.'
                    : result.success
                        ? 'Step completed but verification evidence is missing or failed.'
                        : 'Step did not complete successfully.',
                detail: result,
            };
    }
}

export async function executePlan(plan: Plan): Promise<ExecutionResult> {
    const taskName = plan.goal ?? 'Unnamed task';
    initializeWorldState(taskName);
    const startTime = new Date().toISOString();
    const stepResults: ExecutionStepResult[] = [];
    let overallSuccess = true;
    let recoveries = 0;

    for (let index = 0; index < plan.steps.length; index += 1) {
        const step = plan.steps[index];
        setCurrentStep(step.note || `${step.intent} ${step.target ?? ''}`.trim(), index);
        const stepStart = new Date().toISOString();
        const { result, success } = await executeAction(step);
        const verification = await verifyStep(step, result);
        let recoveryAttempts = 0;
        let recovery: any = null;
        let stepSuccess = success && verification.verified;

        if (!stepSuccess) {
            recordFailure(step.note || step.intent, verification.reason);
            const hint = getVerificationHint(step);
            const recoveryResult = await recoverFromAutomationFailure(step.note || step.intent, result, hint);
            recoveryAttempts = recoveryResult.attempts;
            recovery = recoveryResult;
            recoveries += recoveryAttempts;
            if (recoveryResult.recovered) {
                stepSuccess = true;
                recordRecovery(step.note || step.intent, recoveryResult.attempts, recoveryResult.finalReason);
            } else {
                overallSuccess = false;
            }
        }

        const stepEnd = new Date().toISOString();
        const executionResult: ExecutionStepResult = {
            step,
            index,
            startTime: stepStart,
            endTime: stepEnd,
            success: stepSuccess,
            verificationResult: verification.verified,
            recoveryAttempts,
            note: step.note,
            raw: result,
            recovery,
        };
        logStepExecution({
            task: taskName,
            step: step.note || step.intent,
            index,
            startTime: stepStart,
            endTime: stepEnd,
            success: stepSuccess,
            verificationResult: verification.verified,
            recoveryAttempts,
            note: step.note,
            raw: result,
        });
        stepResults.push(executionResult);
        if (!stepSuccess) {
            // stop execution on unrecoverable failure to avoid dangerous cascading actions
            break;
        }
    }

    const endTime = new Date().toISOString();
    const result: ExecutionResult = {
        success: overallSuccess,
        goal: plan.goal,
        plan,
        steps: stepResults,
        objective: plan.goal,
        worldState: snapshotWorldState(),
        failures: stepResults.filter((item) => !item.success),
        recoveries,
    };

    logTaskSummary({
        task: taskName,
        goal: plan.goal,
        steps: plan.steps.length,
        success: overallSuccess,
        startTime,
        endTime,
        failures: result.failures.length,
        recoveries,
        observation: await observeSystem(),
    });

    return result;
}
