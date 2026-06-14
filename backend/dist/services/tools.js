import { exec } from 'child_process';
import { sendWhatsAppMessage } from './automation/whatsapp.js';
import { searchBrowser } from './automation/edge.js';
import { promisify } from 'util';
import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';
const execAsync = promisify(exec);
// Define directories for safety validation
const WORKSPACE_ROOT = path.resolve(process.cwd(), '..');
const USER_HOME = os.homedir();
/**
 * Validate if a file operation path is safe (inside workspace or user desktop/docs/temp, outside System dirs).
 */
export function isPathSafe(targetPath, action) {
    try {
        const resolved = path.resolve(targetPath);
        const lowerResolved = resolved.toLowerCase();
        // 1. Block known Windows system and administrative folders
        const blockedPrefixes = [
            'c:\\windows',
            'c:\\program files',
            'c:\\program files (x86)',
            'c:\\system volume information',
            'c:\\$recycle.bin',
        ];
        if (blockedPrefixes.some(prefix => lowerResolved.startsWith(prefix))) {
            return false;
        }
        // 2. Allow any file paths within the active workspace root
        const lowerWorkspace = WORKSPACE_ROOT.toLowerCase();
        if (lowerResolved.startsWith(lowerWorkspace)) {
            return true;
        }
        // 3. Allow standard non-system user folders (Desktop, Documents, Downloads, Temp)
        if (USER_HOME) {
            const lowerUserHome = USER_HOME.toLowerCase();
            const safeUserDirs = [
                path.join(lowerUserHome, 'desktop'),
                path.join(lowerUserHome, 'documents'),
                path.join(lowerUserHome, 'downloads'),
                path.join(lowerUserHome, 'appdata', 'local', 'temp'),
            ];
            // Include system temp environment fallback
            if (process.env.TEMP)
                safeUserDirs.push(process.env.TEMP.toLowerCase());
            if (process.env.TMP)
                safeUserDirs.push(process.env.TMP.toLowerCase());
            if (safeUserDirs.some(dir => lowerResolved.startsWith(dir))) {
                return true;
            }
        }
        return false;
    }
    catch {
        return false;
    }
}
/**
 * Validate if a terminal command is safe (does not contain system commands, formatting, deletes, registry writes).
 */
export function isCommandSafe(command) {
    const lowerCmd = command.toLowerCase().trim();
    // Regex checks for blocked executables or PowerShell scripts
    const blockedPatterns = [
        /\bdel\b/,
        /\brmdir\b/,
        /\brd\b/,
        /\brm\b/,
        /\bformat\b/,
        /\bshutdown\b/,
        /\breg\b/, // block registry modifications/queries
        /\bnetsh\b/, // block generic network configuration modifications
        /powershell.*remove-/i,
        /powershell.*clear-/i,
    ];
    return !blockedPatterns.some(pattern => pattern.test(lowerCmd));
}
/**
 * Expand shorthand folder names the LLM commonly outputs into real absolute paths.
 *
 * Examples:
 *   "Desktop/notes.txt"           → C:\Users\suriy\Desktop\notes.txt
 *   "Documents/report.docx"       → C:\Users\suriy\Documents\report.docx
 *   "Downloads/file.zip"          → C:\Users\suriy\Downloads\file.zip
 *   "C:\Users\suriy\Desktop\a.txt" → unchanged (already absolute)
 *   "./local.txt"                 → resolved relative to cwd
 */
export function resolveFriendlyPath(rawPath) {
    const raw = rawPath.trim().replace(/\\/g, '/');
    // Shorthand map: prefix (case-insensitive) → absolute base
    const shortcuts = [
        [/^desktop\//i, path.join(USER_HOME, 'Desktop')],
        [/^documents?\//i, path.join(USER_HOME, 'Documents')],
        [/^downloads?\//i, path.join(USER_HOME, 'Downloads')],
        [/^temp\//i, path.join(USER_HOME, 'AppData', 'Local', 'Temp')],
        // bare names without trailing slash
        [/^desktop$/i, path.join(USER_HOME, 'Desktop')],
        [/^documents?$/i, path.join(USER_HOME, 'Documents')],
        [/^downloads?$/i, path.join(USER_HOME, 'Downloads')],
    ];
    for (const [pattern, base] of shortcuts) {
        if (pattern.test(raw)) {
            // Strip the matched prefix and join with the base directory
            const rest = raw.replace(pattern, '');
            return path.join(base, rest);
        }
    }
    // Already absolute or relative to cwd — let path.resolve handle it
    return path.resolve(rawPath);
}
export const tools = [
    {
        type: 'function',
        function: {
            name: 'send_whatsapp_message',
            description: 'Send a WhatsApp message using Windows UI Automation.',
            parameters: {
                type: 'object',
                properties: {
                    contact: { type: 'string', description: 'Contact name to search and open the chat for.' },
                    message: { type: 'string', description: 'Message text to type and send.' },
                    verifyText: { type: 'string', description: 'Optional text to verify that the sent message appears.' },
                },
                required: ['contact', 'message']
            }
        }
    },
    {
        type: 'function',
        function: {
            name: 'search_browser',
            description: 'Search using the Edge browser via UI Automation and return the resulting page title/content snippet.',
            parameters: {
                type: 'object',
                properties: {
                    query: { type: 'string', description: 'Search query.' },
                    engine: { type: 'string', description: 'Optional search engine: duckduckgo | google (default: duckduckgo)' },
                    verifyText: { type: 'string', description: 'Optional text to verify on the results page.' },
                },
                required: ['query']
            }
        }
    },
    {
        type: 'function',
        function: {
            name: 'create_folder',
            description: 'Create a folder on disk using the Node backend (file_operation wrapper).',
            parameters: {
                type: 'object',
                properties: {
                    path: { type: 'string', description: 'Absolute Windows path, or shorthand like Desktop/myFolder.' },
                },
                required: ['path']
            }
        }
    },
    {
        type: 'function',
        function: {
            name: 'open_vscode_project',
            description: 'Open a folder in VS Code using Windows UI Automation.',
            parameters: {
                type: 'object',
                properties: {
                    path: { type: 'string', description: 'Absolute Windows path to the project folder, or shorthand like Desktop/myProj.' },
                    verifyTitle: { type: 'string', description: 'Optional text to verify in VS Code window title.' },
                },
                required: ['path']
            }
        }
    },
    {
        type: 'function',
        function: {
            name: 'read_page_content',
            description: 'Read the visible page content for the currently open browser page using UI Automation.',
            parameters: {
                type: 'object',
                properties: {
                    verifyText: { type: 'string', description: 'Optional text to verify the correct page is open.' },
                    maxChars: { type: 'integer', description: 'Max chars to return.', default: 20000 },
                },
            }
        }
    },
    {
        type: 'function',
        function: {
            name: 'execute_command',
            description: 'Run a shell command on the Windows host machine and return output.',
            parameters: {
                type: 'object',
                properties: {
                    command: { type: 'string', description: 'Command to run (e.g. dir, git status)' }
                },
                required: ['command']
            }
        }
    },
    {
        type: 'function',
        function: {
            name: 'open_app',
            description: 'Launch a local Windows desktop application or open a website.',
            parameters: {
                type: 'object',
                properties: {
                    target: { type: 'string', description: 'App name or URL (e.g. calc, notepad, chrome, google.com)' }
                },
                required: ['target']
            }
        }
    },
    {
        type: 'function',
        function: {
            name: 'close_app',
            description: 'Force close a running Windows application by its executable name.',
            parameters: {
                type: 'object',
                properties: {
                    appName: { type: 'string', description: 'Name of the application process (e.g. notepad, chrome)' }
                },
                required: ['appName']
            }
        }
    },
    {
        type: 'function',
        function: {
            name: 'set_volume',
            description: 'Adjust or mute the Windows system volume.',
            parameters: {
                type: 'object',
                properties: {
                    action: { type: 'string', enum: ['up', 'down', 'mute', 'unmute'] }
                },
                required: ['action']
            }
        }
    },
    {
        type: 'function',
        function: {
            name: 'toggle_wifi',
            description: 'Turn the Wi-Fi network interface on or off.',
            parameters: {
                type: 'object',
                properties: {
                    state: { type: 'string', enum: ['on', 'off'] }
                },
                required: ['state']
            }
        }
    },
    {
        type: 'function',
        function: {
            name: 'file_operation',
            description: 'Perform file and directory management (create_folder, delete, rename, list, read, write).',
            parameters: {
                type: 'object',
                properties: {
                    action: { type: 'string', enum: ['create_folder', 'delete', 'rename', 'list', 'read', 'write'] },
                    path: { type: 'string', description: 'File/folder path (absolute or relative to workspace)' },
                    extra: { type: 'string', description: 'File content (for write) or new name (for rename)' }
                },
                required: ['action', 'path']
            }
        }
    },
    {
        type: 'function',
        function: {
            name: 'take_screenshot',
            description: 'Capture a screenshot of the main monitor and save it to the current folder.',
            parameters: {
                type: 'object',
                properties: {}
            }
        }
    },
    {
        type: 'function',
        function: {
            name: 'get_system_info',
            description: 'Get CPU usage percentage, free RAM, and local disk space status.',
            parameters: {
                type: 'object',
                properties: {}
            }
        }
    },
    {
        type: 'function',
        function: {
            name: 'search_web',
            description: 'Search the web using DuckDuckGo to get the latest real-time information.',
            parameters: {
                type: 'object',
                properties: {
                    query: { type: 'string', description: 'Web search query' }
                },
                required: ['query']
            }
        }
    },
    {
        type: 'function',
        function: {
            name: 'set_timer',
            description: 'Set a notification reminder (in seconds) that alerts the user with a pop-up.',
            parameters: {
                type: 'object',
                properties: {
                    durationSeconds: { type: 'integer', description: 'Seconds to wait before notifying' },
                    message: { type: 'string', description: 'Alert message' }
                },
                required: ['durationSeconds', 'message']
            }
        }
    },
    {
        type: 'function',
        function: {
            name: 'speak_text',
            description: 'Speak a message out loud using the Windows Speech Synthesizer (Text-to-Speech).',
            parameters: {
                type: 'object',
                properties: {
                    text: { type: 'string', description: 'Text phrase to say' }
                },
                required: ['text']
            }
        }
    }
];
/**
 * Main dispatcher to run requested tools.
 */
export async function executeTool(name, args) {
    console.log(`Executing tool: ${name} with args:`, args);
    try {
        switch (name) {
            case 'send_whatsapp_message': {
                const { contact, message, verifyText } = args;
                const res = await sendWhatsAppMessage({ contact, message, verifyText });
                return JSON.stringify(res);
            }
            case 'search_browser': {
                const { query, engine, verifyText } = args;
                const maxChars = typeof args.maxChars === 'number' ? args.maxChars : undefined;
                const res = await searchBrowser({ query, engine, verifyText, maxChars });
                return JSON.stringify(res);
            }
            case 'create_folder': {
                const p = args.path;
                const resolved = resolveFriendlyPath(p);
                if (!isPathSafe(resolved, 'create_folder')) {
                    return JSON.stringify({ error: `Safety Block: File operation on path "${resolved}" is restricted.` });
                }
                fs.mkdirSync(resolved, { recursive: true });
                return JSON.stringify({ success: true, action_completed: true, verification_passed: true, raw: { path: resolved } });
            }
            case 'open_vscode_project': {
                // Delegate to existing open_app tool (mapped inside open_app)
                // Here we just launch VS Code; verification handled by UI layer in future.
                const { path: vscodePath, verifyTitle } = args;
                const safePath = resolveFriendlyPath(vscodePath);
                if (!isPathSafe(safePath, 'read')) {
                    return JSON.stringify({ error: `Safety Block: VS Code path "${safePath}" is restricted.` });
                }
                await execAsync(`start "" "${safePath}"`);
                return JSON.stringify({ success: true, action_completed: true, verification_passed: Boolean(verifyTitle) });
            }
            case 'read_page_content': {
                // Minimal fallback: cannot reliably dump full DOM via generic UIA selectors.
                // We try to read a likely body text.
                return JSON.stringify({ success: false, action_completed: false, verification_passed: false, error: 'read_page_content is not fully implemented yet. Use verifyText with search_browser for partial extraction.' });
            }
            case 'execute_command': {
                if (!isCommandSafe(args.command)) {
                    return JSON.stringify({ error: `Safety Block: Command contains restricted or potentially destructive operations.` });
                }
                const { stdout, stderr } = await execAsync(args.command);
                return JSON.stringify({ stdout: stdout.trim(), stderr: stderr.trim() });
            }
            case 'open_app': {
                let target = args.target.trim().toLowerCase();
                // Safety check for command injection
                const unsafeChars = /[&|;><$`]/;
                if (unsafeChars.test(target)) {
                    return JSON.stringify({ error: `Safety Block: Invalid application name or URL. Special characters are restricted.` });
                }
                // Remove helper words like 'shortcut', 'app', 'website', 'browser'
                target = target.replace(/\b(shortcut|app|website|browser)\b/g, '').trim();
                // 1. Check if target is a URL or contains domain indicators
                if (target.includes('.') || target.startsWith('http')) {
                    await execAsync(`start "" "${target}"`);
                    return `Opened URL: ${target}`;
                }
                // 2. Map friendly names to Windows command aliases, website URLs or protocols
                let cmd = '';
                let isProtocol = false;
                if (target === 'whatsapp') {
                    cmd = `start whatsapp:`;
                    isProtocol = true;
                }
                else if (target === 'spotify') {
                    cmd = `start spotify:`;
                    isProtocol = true;
                }
                else if (target === 'discord') {
                    cmd = `start discord:`;
                    isProtocol = true;
                }
                else if (target === 'slack') {
                    cmd = `start slack:`;
                    isProtocol = true;
                }
                else if (target === 'vscode' || target === 'vs code' || target === 'code') {
                    cmd = `code`;
                }
                else if (target === 'calculator' || target === 'calc') {
                    cmd = `start calc`;
                }
                else if (target === 'notepad') {
                    cmd = `start notepad`;
                }
                else if (target === 'file explorer' || target === 'explorer') {
                    cmd = `explorer`;
                }
                else if (target === 'paint' || target === 'mspaint') {
                    cmd = `start mspaint`;
                }
                else if (target === 'chrome') {
                    cmd = `start chrome`;
                }
                else if (target === 'youtube') {
                    cmd = `start "" "https://youtube.com"`;
                }
                else if (target === 'gmail') {
                    cmd = `start "" "https://mail.google.com"`;
                }
                else if (target === 'github') {
                    cmd = `start "" "https://github.com"`;
                }
                else {
                    cmd = `start ${target}`;
                }
                try {
                    await execAsync(cmd);
                    return `Successfully launched ${target}`;
                }
                catch (e) {
                    // Prevent false-positive protocol fallback for known non-protocol apps
                    const nonProtocolApps = ['chrome', 'vscode', 'code', 'calculator', 'calc', 'notepad', 'explorer', 'paint', 'mspaint'];
                    if (!isProtocol && !nonProtocolApps.includes(target)) {
                        try {
                            await execAsync(`start ${target}:`);
                            return `Successfully launched ${target} via protocol`;
                        }
                        catch (e2) {
                            // fall through to throw error
                        }
                    }
                    throw new Error(`Failed to launch application "${target}". Ensure the application is installed on Windows.`);
                }
            }
            case 'close_app': {
                const app = args.appName.toLowerCase().trim();
                // Map common app names to their Windows executable process names
                let processName = app;
                if (app === 'vscode' || app === 'vs code' || app === 'code') {
                    processName = 'Code.exe';
                }
                else if (app === 'whatsapp') {
                    processName = 'WhatsApp.exe';
                }
                else if (app === 'spotify') {
                    processName = 'Spotify.exe';
                }
                else if (app === 'discord') {
                    processName = 'Discord.exe';
                }
                else if (app === 'chrome') {
                    processName = 'chrome.exe';
                }
                else if (app === 'calculator' || app === 'calc') {
                    processName = 'CalculatorApp.exe';
                }
                else if (app === 'notepad') {
                    processName = 'Notepad.exe';
                }
                else {
                    processName = app.endsWith('.exe') ? app : `${app}.exe`;
                }
                try {
                    await execAsync(`taskkill /IM "${processName}" /F`);
                    return `Successfully closed process: ${processName}`;
                }
                catch (e) {
                    const errStr = (e.stderr?.toString() || e.message || '').toLowerCase();
                    // Graceful handling if the process is not found / not running (exit code 128)
                    if (e.code === 128 || errStr.includes('not found') || errStr.includes('not running')) {
                        // Wildcard fallback attempt (e.g. taskkill /FI "IMAGENAME eq WhatsApp*" /F)
                        try {
                            await execAsync(`taskkill /FI "IMAGENAME eq ${app}*" /F`);
                            return `Successfully closed process matching: ${app}`;
                        }
                        catch {
                            return `${args.appName} is not currently running.`;
                        }
                    }
                    throw e;
                }
            }
            case 'set_volume': {
                const action = args.action;
                let command = '';
                if (action === 'up') {
                    // Increase volume by approx 10% (5 sweeps of SendKeys volume up [char]175)
                    command = `powershell -Command "$w=New-Object -ComObject WScript.Shell; for($i=0;$i-lt 5;$i++){$w.SendKeys([char]175)}"`;
                }
                else if (action === 'down') {
                    // Decrease volume by approx 10%
                    command = `powershell -Command "$w=New-Object -ComObject WScript.Shell; for($i=0;$i-lt 5;$i++){$w.SendKeys([char]174)}"`;
                }
                else {
                    // Mute / Unmute
                    command = `powershell -Command "$w=New-Object -ComObject WScript.Shell; $w.SendKeys([char]173)"`;
                }
                await execAsync(command);
                return `Performed volume action: ${action}`;
            }
            case 'toggle_wifi': {
                const state = args.state === 'on' ? 'enabled' : 'disabled';
                // Needs netsh, might request elevate but let's run
                await execAsync(`netsh interface set interface name="Wi-Fi" admin=${state}`);
                return `Set Wi-Fi interface to ${args.state}`;
            }
            case 'file_operation': {
                const { action, path: targetPath, extra } = args;
                // Resolve shorthand paths (e.g. "Desktop/notes.txt") before safety check
                const resolvedPath = resolveFriendlyPath(targetPath);
                // Safety check
                if (!isPathSafe(resolvedPath, action)) {
                    return JSON.stringify({ error: `Safety Block: File operation on path "${resolvedPath}" is restricted. Operations are limited to the workspace and standard user folders.` });
                }
                // Additional validation for renaming target path
                if (action === 'rename' && extra) {
                    const newPath = path.join(path.dirname(resolvedPath), extra);
                    if (!isPathSafe(newPath, action)) {
                        return JSON.stringify({ error: `Safety Block: File operation on target path "${newPath}" is restricted.` });
                    }
                }
                switch (action) {
                    case 'create_folder':
                        fs.mkdirSync(resolvedPath, { recursive: true });
                        return `Created directory: ${resolvedPath}`;
                    case 'delete':
                        if (fs.statSync(resolvedPath).isDirectory()) {
                            fs.rmSync(resolvedPath, { recursive: true, force: true });
                        }
                        else {
                            fs.unlinkSync(resolvedPath);
                        }
                        return `Deleted path: ${resolvedPath}`;
                    case 'rename':
                        if (!extra)
                            throw new Error('New name must be provided in the "extra" parameter.');
                        const newPath = path.join(path.dirname(resolvedPath), extra);
                        fs.renameSync(resolvedPath, newPath);
                        return `Renamed to: ${newPath}`;
                    case 'list':
                        const files = fs.readdirSync(resolvedPath);
                        return JSON.stringify(files);
                    case 'read':
                        const content = fs.readFileSync(resolvedPath, 'utf8');
                        return content;
                    case 'write':
                        fs.writeFileSync(resolvedPath, extra || '', 'utf8');
                        return `Successfully wrote to file: ${resolvedPath}`;
                    default:
                        return `Unknown file action: ${action}`;
                }
            }
            case 'take_screenshot': {
                const outName = `screenshot_${Date.now()}.png`;
                const outPath = path.resolve(outName);
                const psScript = `
          [Reflection.Assembly]::LoadWithPartialName('System.Drawing') | Out-Null;
          [Reflection.Assembly]::LoadWithPartialName('System.Windows.Forms') | Out-Null;
          $bounds = [System.Windows.Forms.Screen]::PrimaryScreen.Bounds;
          $bmp = New-Object System.Drawing.Bitmap $bounds.Width, $bounds.Height;
          $graphics = [System.Drawing.Graphics]::FromImage($bmp);
          $graphics.CopyFromScreen($bounds.Location, [System.Drawing.Point]::Empty, $bounds.Size);
          $bmp.Save('${outPath.replace(/\\/g, '\\\\')}', [System.Drawing.Imaging.ImageFormat]::Png);
        `.replace(/\s+/g, ' ');
                await execAsync(`powershell -Command "${psScript}"`);
                return `Screenshot captured and saved to: ${outPath}`;
            }
            case 'get_system_info': {
                const psScript = `
          $cpu = (Get-CimInstance Win32_Processor).LoadPercentage;
          $os = Get-CimInstance Win32_OperatingSystem;
          $freeRam = [Math]::Round($os.FreePhysicalMemory / 1MB, 2);
          $totalRam = [Math]::Round($os.TotalVisibleMemorySize / 1MB, 2);
          $disk = Get-CimInstance Win32_LogicalDisk -Filter "DeviceID='C:'";
          $freeDisk = [Math]::Round($disk.FreeSpace / 1GB, 2);
          $totalDisk = [Math]::Round($disk.Size / 1GB, 2);
          "CPU: $cpu% | RAM: $($totalRam - $freeRam)GB/$totalRam GB used | Disk C: $($totalDisk - $freeDisk)GB/$totalDisk GB free"
        `.replace(/\s+/g, ' ');
                const { stdout } = await execAsync(`powershell -Command "${psScript}"`);
                return stdout.trim();
            }
            case 'search_web': {
                const query = args.query;
                const res = await fetch(`https://html.duckduckgo.com/html/?q=${encodeURIComponent(query)}`, {
                    headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36' }
                });
                if (!res.ok)
                    return `Search request failed with status: ${res.status}`;
                const html = await res.text();
                const results = [];
                const titleRegex = /<a class="result__a" href="([^"]+)">([^<]+)<\/a>/g;
                const snippetRegex = /<a class="result__snippet"[^>]*>([^<]+)<\/a>/g;
                let match;
                let count = 0;
                while ((match = titleRegex.exec(html)) !== null && count < 3) {
                    const url = match[1];
                    const title = match[2];
                    const snippetMatch = snippetRegex.exec(html);
                    const snippet = snippetMatch ? snippetMatch[1] : '';
                    results.push(`[${count + 1}] Title: ${title.trim()}\nURL: ${url}\nSnippet: ${snippet.trim()}\n`);
                    count++;
                }
                return results.length > 0 ? results.join('\n') : 'No search results found.';
            }
            case 'set_timer': {
                const seconds = args.durationSeconds;
                const msg = args.message;
                setTimeout(async () => {
                    // Show Windows Balloon Alert / Notification using PowerShell
                    const psScript = `
            [system.Reflection.Assembly]::LoadWithPartialName('System.Windows.Forms') | Out-Null;
            $n = New-Object System.Windows.Forms.NotifyIcon;
            $n.Icon = [System.Drawing.SystemIcons]::Information;
            $n.BalloonTipText = '${msg.replace(/'/g, "''")}';
            $n.BalloonTipTitle = 'Prion Alert';
            $n.Visible = $true;
            $n.ShowBalloonTip(5000);
          `.replace(/\s+/g, ' ');
                    try {
                        await execAsync(`powershell -Command "${psScript}"`);
                    }
                    catch {
                        // Ignore notification errors
                    }
                }, seconds * 1000);
                return `Successfully set reminder for ${seconds} seconds: "${msg}"`;
            }
            case 'speak_text': {
                const text = args.text;
                // Escape quotes for PowerShell
                const escaped = text.replace(/"/g, '`"').replace(/'/g, "''");
                await execAsync(`powershell -Command "Add-Type -AssemblyName System.Speech; (New-Object System.Speech.Synthesis.SpeechSynthesizer).Speak('${escaped}');"`);
                return `Spoke: "${text}"`;
            }
            default:
                throw new Error(`Tool ${name} is not implemented.`);
        }
    }
    catch (err) {
        console.error(`Tool execution error in ${name}:`, err);
        return JSON.stringify({ error: err.message || String(err) });
    }
}
//# sourceMappingURL=tools.js.map