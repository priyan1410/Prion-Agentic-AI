import fs from 'fs';
import path from 'path';

const LOG_DIR = path.join(process.cwd(), 'logs');
const LOG_FILE = path.join(LOG_DIR, 'agent.log');

export function ensureLogsDirectory(): void {
    try {
        fs.mkdirSync(LOG_DIR, { recursive: true });
    } catch {
        // Directory may already exist or creation is not critical.
    }
}

function appendLog(entry: Record<string, any>): void {
    ensureLogsDirectory();
    try {
        fs.appendFileSync(LOG_FILE, `${JSON.stringify(entry)}\n`, 'utf8');
    } catch (error) {
        console.error('[logger] Failed to append log:', error);
    }
}

export function logTaskEvent(event: string, details: Record<string, any>): void {
    appendLog({
        timestamp: new Date().toISOString(),
        type: 'task_event',
        event,
        details,
    });
}

export function logStepExecution(params: {
    task: string;
    step: string;
    index: number;
    startTime: string;
    endTime: string;
    success: boolean;
    verificationResult: boolean;
    recoveryAttempts: number;
    note?: string;
    raw?: any;
}): void {
    appendLog({
        timestamp: new Date().toISOString(),
        type: 'step_execution',
        task: params.task,
        step: params.step,
        index: params.index,
        startTime: params.startTime,
        endTime: params.endTime,
        success: params.success,
        verificationResult: params.verificationResult,
        recoveryAttempts: params.recoveryAttempts,
        note: params.note ?? null,
        raw: params.raw ?? null,
    });
}

export function logTaskSummary(params: {
    task: string;
    goal: string;
    steps: number;
    success: boolean;
    startTime: string;
    endTime: string;
    failures: number;
    recoveries: number;
    observation?: any;
}): void {
    appendLog({
        timestamp: new Date().toISOString(),
        type: 'task_summary',
        task: params.task,
        goal: params.goal,
        steps: params.steps,
        success: params.success,
        startTime: params.startTime,
        endTime: params.endTime,
        failures: params.failures,
        recoveries: params.recoveries,
        observation: params.observation ?? null,
    });
}
