import fs from 'fs';
import path from 'path';
import { ensureLogsDirectory } from '../services/logger.js';

export interface WorldState {
    currentTask: string | null;
    currentStep: string | null;
    currentStepIndex: number;
    runningApps: string[];
    openWindows: string[];
    createdFiles: string[];
    deletedFiles: string[];
    failures: Array<{ step: string; reason: string; time: string }>;
    recoveries: Array<{ step: string; attempt: number; outcome: string; time: string }>;
    lastUpdated: string;
}

const LOG_DIR = path.join(process.cwd(), 'logs');
const STATE_FILE = path.join(LOG_DIR, 'worldState.json');

export const worldState: WorldState = {
    currentTask: null,
    currentStep: null,
    currentStepIndex: 0,
    runningApps: [],
    openWindows: [],
    createdFiles: [],
    deletedFiles: [],
    failures: [],
    recoveries: [],
    lastUpdated: new Date().toISOString(),
};

function persistState(): void {
    ensureLogsDirectory();
    try {
        fs.writeFileSync(STATE_FILE, JSON.stringify(worldState, null, 2), 'utf8');
    } catch (error) {
        console.error('[worldState] Failed to persist state:', error);
    }
}

export function initializeWorldState(task?: string): void {
    worldState.currentTask = task ?? null;
    worldState.currentStep = null;
    worldState.currentStepIndex = 0;
    worldState.failures = [];
    worldState.recoveries = [];
    worldState.lastUpdated = new Date().toISOString();
    persistState();
}

export function setCurrentStep(step: string | null, index: number): void {
    worldState.currentStep = step;
    worldState.currentStepIndex = index;
    worldState.lastUpdated = new Date().toISOString();
    persistState();
}

export function recordRunningApp(appName: string): void {
    const normalized = appName.trim();
    if (normalized && !worldState.runningApps.includes(normalized)) {
        worldState.runningApps.push(normalized);
        worldState.lastUpdated = new Date().toISOString();
        persistState();
    }
}

export function recordOpenWindow(title: string): void {
    const normalized = title.trim();
    if (normalized && !worldState.openWindows.includes(normalized)) {
        worldState.openWindows.push(normalized);
        worldState.lastUpdated = new Date().toISOString();
        persistState();
    }
}

export function recordFileCreated(filePath: string): void {
    const normalized = filePath.trim();
    if (normalized && !worldState.createdFiles.includes(normalized)) {
        worldState.createdFiles.push(normalized);
        worldState.lastUpdated = new Date().toISOString();
        persistState();
    }
}

export function recordFileDeleted(filePath: string): void {
    const normalized = filePath.trim();
    if (normalized && !worldState.deletedFiles.includes(normalized)) {
        worldState.deletedFiles.push(normalized);
        worldState.lastUpdated = new Date().toISOString();
        persistState();
    }
}

export function recordFailure(step: string, reason: string): void {
    worldState.failures.push({
        step,
        reason,
        time: new Date().toISOString(),
    });
    worldState.lastUpdated = new Date().toISOString();
    persistState();
}

export function recordRecovery(step: string, attempt: number, outcome: string): void {
    worldState.recoveries.push({
        step,
        attempt,
        outcome,
        time: new Date().toISOString(),
    });
    worldState.lastUpdated = new Date().toISOString();
    persistState();
}

export function snapshotWorldState(): WorldState {
    return { ...worldState };
}
