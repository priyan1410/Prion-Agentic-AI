import fs from 'fs';
import type { AutomationResult } from '../services/automation/uiAutomation.js';
import { observeApplication, observeWindow, observeFile } from './observerAgent.js';

export interface VerificationResult {
    verified: boolean;
    reason: string;
    detail?: any;
}

export async function verifyAppOpen(appName: string): Promise<VerificationResult> {
    const observation = await observeApplication(appName);
    const verified = observation !== null;
    return {
        verified,
        reason: verified ? `Application '${appName}' is running.` : `Application '${appName}' is not detected.`,
        detail: observation,
    };
}

export async function verifyWindowOpen(title: string): Promise<VerificationResult> {
    const observation = await observeWindow(title);
    const verified = observation.found;
    return {
        verified,
        reason: verified ? `Window '${observation.title}' is open.` : `Window '${title}' was not found among open windows.`,
        detail: observation,
    };
}

export async function verifyFileCreated(path: string): Promise<VerificationResult> {
    const observation = await observeFile(path);
    const verified = observation.exists;
    return {
        verified,
        reason: verified ? `File exists at ${path}.` : `File does not exist at ${path}.`,
        detail: observation,
    };
}

export async function verifyFileDeleted(path: string): Promise<VerificationResult> {
    const observation = await observeFile(path);
    const verified = !observation.exists;
    return {
        verified,
        reason: verified ? `File was successfully deleted: ${path}.` : `File still exists at ${path}.`,
        detail: observation,
    };
}

export async function verifyActionResult(result: AutomationResult, expected?: string): Promise<VerificationResult> {
    if (!result.success || !result.action_completed) {
        return {
            verified: false,
            reason: 'Automation action did not complete successfully.',
            detail: result.raw ?? result,
        };
    }

    if (expected) {
        const payloadText = JSON.stringify(result.raw || result);
        const verified = payloadText.toLowerCase().includes(expected.toLowerCase());
        return {
            verified,
            reason: verified ? `Expected verification text '${expected}' was found.` : `Expected verification text '${expected}' was not present in action result.`,
            detail: result.raw,
        };
    }

    return {
        verified: true,
        reason: 'Action completed and returned success.',
        detail: result.raw ?? result,
    };
}
