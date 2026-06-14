import { logTaskEvent } from '../services/logger.js';
import { verifyAppOpen, verifyWindowOpen, verifyFileCreated, verifyFileDeleted, verifyActionResult } from './verifierAgent.js';
import type { AutomationResult } from '../services/automation/uiAutomation.js';

export interface RecoveryPlan {
    recovered: boolean;
    attempts: number;
    actions: string[];
    finalReason: string;
}

const MAX_RETRIES = 3;

export async function recoverFromAutomationFailure(
    stepDescription: string,
    result: AutomationResult,
    verificationHint?: { appName?: string; windowTitle?: string; filePath?: string; expectedText?: string },
): Promise<RecoveryPlan> {
    const actions: string[] = [];
    let recovered = false;
    let attempt = 0;
    let finalReason = 'Recovery did not complete.';

    for (attempt = 1; attempt <= MAX_RETRIES; attempt += 1) {
        actions.push(`Attempt ${attempt} for '${stepDescription}'`);
        logTaskEvent('recovery_attempt', {
            step: stepDescription,
            attempt,
            reason: result.raw ?? null,
        });

        // Basic retry logic: re-run verification checks after short wait.
        try {
            await new Promise((resolve) => setTimeout(resolve, 1500));

            if (verificationHint?.appName) {
                const verification = await verifyAppOpen(verificationHint.appName);
                if (verification.verified) {
                    recovered = true;
                    finalReason = `App '${verificationHint.appName}' is now detected.`;
                    break;
                }
            }

            if (verificationHint?.windowTitle) {
                const verification = await verifyWindowOpen(verificationHint.windowTitle);
                if (verification.verified) {
                    recovered = true;
                    finalReason = `Window '${verificationHint.windowTitle}' is now detected.`;
                    break;
                }
            }

            if (verificationHint?.filePath && result.action_completed) {
                const verification = await verifyFileCreated(verificationHint.filePath);
                if (verification.verified) {
                    recovered = true;
                    finalReason = `File exists at ${verificationHint.filePath}.`;
                    break;
                }
            }

            if (verificationHint?.filePath && !result.action_completed) {
                const verification = await verifyFileDeleted(verificationHint.filePath);
                if (verification.verified) {
                    recovered = true;
                    finalReason = `File removal verified at ${verificationHint.filePath}.`;
                    break;
                }
            }

            if (verificationHint?.expectedText) {
                const verification = await verifyActionResult(result, verificationHint.expectedText);
                if (verification.verified) {
                    recovered = true;
                    finalReason = `Expected text '${verificationHint.expectedText}' confirmed.`;
                    break;
                }
            }
        } catch (error) {
            actions.push(`Recovery attempt error: ${String(error)}`);
        }
    }

    if (!recovered) {
        finalReason = `Recovery failed after ${MAX_RETRIES} attempts.`;
    }

    logTaskEvent('recovery_result', {
        step: stepDescription,
        recovered,
        attempts: attempt - 1,
        finalReason,
        actions,
    });

    return {
        recovered,
        attempts: attempt - 1,
        actions,
        finalReason,
    };
}
