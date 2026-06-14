import { exec } from 'child_process';
import { promisify } from 'util';
import fs from 'fs';
import type { WorldState } from '../core/worldState.js';
import { worldState } from '../core/worldState.js';
import { findWindow } from '../services/automation/uiAutomation.js';

const execAsync = promisify(exec);

export interface ApplicationObservation {
    name: string;
    pid: number;
    title: string;
}

export interface WindowObservation {
    title: string;
    processName: string;
}

export interface SystemObservation {
    runningApps: ApplicationObservation[];
    openWindows: WindowObservation[];
    currentTask?: string | null;
    currentStep?: string | null;
    currentStepIndex?: number;
}

export async function observeSystem(): Promise<SystemObservation> {
    try {
        const ps = `Get-Process | Where-Object { $_.MainWindowTitle -ne '' } | Select-Object Name, Id, MainWindowTitle | ConvertTo-Json`;
        const { stdout } = await execAsync(`powershell -NoProfile -Command "${ps}"`);
        const parsed = JSON.parse(stdout.trim() || '[]');
        const runningApps = Array.isArray(parsed) ? parsed.map((item: any) => ({
            name: item.Name ?? '',
            pid: Number(item.Id ?? 0),
            title: item.MainWindowTitle ?? '',
        })) : [{ name: parsed.Name ?? '', pid: Number(parsed.Id ?? 0), title: parsed.MainWindowTitle ?? '' }];

        const openWindows = runningApps
            .filter((item) => item.title && item.title.trim().length > 0)
            .map((item) => ({ title: item.title, processName: item.name }));

        return {
            runningApps,
            openWindows,
            currentTask: worldState.currentTask,
            currentStep: worldState.currentStep,
            currentStepIndex: worldState.currentStepIndex,
        };
    } catch (error) {
        return {
            runningApps: [],
            openWindows: [],
            currentTask: worldState.currentTask,
            currentStep: worldState.currentStep,
            currentStepIndex: worldState.currentStepIndex,
        };
    }
}

export async function observeApplication(appName: string): Promise<ApplicationObservation | null> {
    const observation = await observeSystem();
    const literal = appName.toLowerCase();
    const match = observation.runningApps.find((app) =>
        app.name.toLowerCase().includes(literal) || app.title.toLowerCase().includes(literal),
    );
    return match ?? null;
}

export async function observeWindow(title: string): Promise<{ found: boolean; title: string; processName?: string }> {
    const normalizedTitle = title.trim().toLowerCase();
    const candidate = await findWindow(title);
    if (candidate?.success && candidate?.action_completed) {
        return { found: true, title, processName: candidate.raw?.name ?? '' };
    }

    const system = await observeSystem();
    const foundWindow = system.openWindows.find((window) => window.title.toLowerCase().includes(normalizedTitle));
    return {
        found: Boolean(foundWindow),
        title: foundWindow?.title ?? title,
        processName: foundWindow?.processName,
    };
}

export async function observeFile(path: string): Promise<{ exists: boolean; path: string; size?: number; modifiedAt?: string }> {
    try {
        if (!fs.existsSync(path)) {
            return { exists: false, path };
        }
        const stats = fs.statSync(path);
        return {
            exists: true,
            path,
            size: stats.size,
            modifiedAt: stats.mtime.toISOString(),
        };
    } catch {
        return { exists: false, path };
    }
}

export async function observeTaskProgress(): Promise<Pick<WorldState, 'currentTask' | 'currentStep' | 'currentStepIndex'>> {
    return {
        currentTask: worldState.currentTask,
        currentStep: worldState.currentStep,
        currentStepIndex: worldState.currentStepIndex,
    };
}
