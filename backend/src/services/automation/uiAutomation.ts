import { exec } from 'child_process';
import { promisify } from 'util';

const execAsync = promisify(exec);

export type AutomationResult = {
  success: boolean;
  action_completed: boolean;
  verification_passed: boolean;
  raw?: any;
};

export type UiaAction =
  | { type: 'open_app'; name: string }
  | { type: 'find_window'; title: string }
  | { type: 'focus_window'; title: string }
  | { type: 'click_element'; selector: string }
  | { type: 'type_text'; text: string }
  | { type: 'press_key'; key: string }
  | { type: 'send_shortcut'; keys: string }
  | { type: 'read_element'; selector: string }
  | { type: 'wait_for_element'; selector: string }
  | { type: 'verify_action'; verification: string };

function escapePsString(input: string): string {
  // PowerShell single-quoted string escaping: ' -> ''
  return input.replace(/'/g, "''");
}

async function runPowerShell(script: string): Promise<any> {
  // Use -NoProfile and -ExecutionPolicy Bypass to avoid local policy issues.
  // Always ask PS to output JSON only.
  const ps = `powershell -NoProfile -ExecutionPolicy Bypass -Command "${script}"`;
  const { stdout, stderr } = await execAsync(ps, { maxBuffer: 10 * 1024 * 1024 });
  const out = (stdout || '').trim();
  const err = (stderr || '').trim();

  if (err) {
    // Many PS commands emit non-fatal messages to stderr; still try JSON parse from stdout.
    if (!out) {
      throw new Error(`PowerShell stderr: ${err}`);
    }
  }

  if (!out) return { success: false, error: 'No PowerShell output.' };

  try {
    return JSON.parse(out);
  } catch {
    return { success: false, error: 'Invalid JSON from PowerShell', raw: out };
  }
}

/**
 * Core dispatcher for UI Automation actions.
 * All actions are executed inside PowerShell using Windows UI Automation.
 */
export async function runAutomationAction(action: UiaAction): Promise<AutomationResult> {
  // Map actions to a single PowerShell script with embedded parameters.
  // NOTE: This repo will run in Node.js on Windows; PowerShell hosts UIA execution.

  const payload = (() => {
    switch (action.type) {
      case 'open_app':
        return { type: action.type, name: action.name };
      case 'find_window':
        return { type: action.type, title: action.title };
      case 'focus_window':
        return { type: action.type, title: action.title };
      case 'click_element':
        return { type: action.type, selector: action.selector };
      case 'type_text':
        return { type: action.type, text: action.text };
      case 'press_key':
        return { type: action.type, key: action.key };
      case 'send_shortcut':
        return { type: action.type, keys: action.keys };
      case 'read_element':
        return { type: action.type, selector: action.selector };
      case 'wait_for_element':
        return { type: action.type, selector: action.selector };
      case 'verify_action':
        return { type: action.type, verification: action.verification };
      default:
        return action;
    }
  })();

  // IMPORTANT: embed payload safely as JSON, without interpolating with string quotes.
  // We pass payload as a single-quoted PowerShell string and ConvertFrom-Json.
  const payloadJson = JSON.stringify(payload);


  const psScript = `
    $ErrorActionPreference = 'Stop';
    Add-Type -AssemblyName System.Windows.Forms | Out-Null;
    Add-Type -AssemblyName UIAutomationClient | Out-Null;

    function EscapeSelector([string]$s){ return $s; }

    function FindWindowByTitle([string]$title){
      $root = [System.Windows.Automation.AutomationElement]::RootElement;
      $cond = New-Object System.Windows.Automation.PropertyCondition([System.Windows.Automation.AutomationElement]::NameProperty, $title);
      $el = $root.FindFirst([System.Windows.Automation.TreeScope]::Children, $cond);
      return $el;
    }

    function FocusWindow([System.Windows.Automation.AutomationElement]$el){
      if($null -eq $el){ return $false; }
      $pat = $el.GetCurrentPattern([System.Windows.Automation.WindowPatternIdentifiers]::WindowPattern);
      if($null -ne $pat){
        $pat.SetWindowVisualState([System.Windows.Automation.WindowVisualState]::Normal);
      }
      [System.Windows.Forms.SendKeys]::SendWait('^');
      try{ $el.SetFocus(); }catch{}
      return $true;
    }

    function ClickElement([string]$selector){
      // Selector format: "name=..." or "automationId=..." or "path=..." (path not implemented)
      $root = [System.Windows.Automation.AutomationElement]::RootElement;
      $parts = $selector.Split('=');
      if($parts.Length -lt 2){ throw 'Invalid selector format. Expected key=value'; }
      $key = $parts[0].Trim().ToLower();
      $val = ($selector.Substring($key.Length + 1)).Trim();

      $cond = $null;
      switch($key){
        'name' { $cond = New-Object System.Windows.Automation.PropertyCondition([System.Windows.Automation.AutomationElement]::NameProperty, $val); }
        'automationid' { $cond = New-Object System.Windows.Automation.PropertyCondition([System.Windows.Automation.AutomationElement]::AutomationIdProperty, $val); }
        default { throw "Unsupported selector key: $key"; }
      }

      $el = $root.FindFirst([System.Windows.Automation.TreeScope]::Descendants, $cond);
      if($null -eq $el){ throw 'Element not found'; }

      $inv = $el.GetCurrentPattern([System.Windows.Automation.InvokePattern]::Pattern);
      if($null -ne $inv){ $inv.Invoke(); return $true; }

      try{ $el.SetFocus(); }catch{}
      $bbox = $el.Current.BoundingRectangle;
      if($bbox.Width -gt 0 -and $bbox.Height -gt 0){
        [System.Windows.Forms.Cursor]::Position = New-Object System.Drawing.Point([int]$bbox.X + 5, [int]$bbox.Y + 5);
        [System.Windows.Forms.SendKeys]::SendWait(' ');
      }
      return $true;
    }

    function TypeText([string]$text){
      [System.Windows.Forms.SendKeys]::SendWait($text);
      return $true;
    }

    function PressKey([string]$key){
      // Map limited keys; fallback to SendWait with token.
      $k = $key.ToLower();
      switch($k){
        'enter' { [System.Windows.Forms.SendKeys]::SendWait('{ENTER}'); return $true; }
        'tab' { [System.Windows.Forms.SendKeys]::SendWait('{TAB}'); return $true; }
        'escape' { [System.Windows.Forms.SendKeys]::SendWait('{ESC}'); return $true; }
        default {
          [System.Windows.Forms.SendKeys]::SendWait($key);
          return $true;
        }
      }
    }

    function SendShortcut([string]$keys){
      // keys example: "ctrl+k" or "ctrl+f"
      $k = $keys.ToLower().Trim();
      $parts = $k.Split('+');
      if($parts.Length -lt 2){ throw 'Shortcut must include +, e.g. ctrl+k'; }
      $mod = $parts[0];
      $main = $parts[$parts.Length-1];

      $send = '';
      if($mod -eq 'ctrl'){ $send = '{CTRL}'; }
      elseif($mod -eq 'alt'){ $send = '{ALT}'; }
      elseif($mod -eq 'shift'){ $send = '{SHIFT}'; }
      else { throw "Unsupported modifier: $mod"; }

      $send2 = $send + $main;
      [System.Windows.Forms.SendKeys]::SendWait($send2);
      return $true;
    }

    function ReadElement([string]$selector){
      $root = [System.Windows.Automation.AutomationElement]::RootElement;
      $parts = $selector.Split('=');
      if($parts.Length -lt 2){ throw 'Invalid selector format. Expected key=value'; }
      $key = $parts[0].Trim().ToLower();
      $val = ($selector.Substring($key.Length + 1)).Trim();

      $cond = $null;
      switch($key){
        'name' { $cond = New-Object System.Windows.Automation.PropertyCondition([System.Windows.Automation.AutomationElement]::NameProperty, $val); }
        'automationid' { $cond = New-Object System.Windows.Automation.PropertyCondition([System.Windows.Automation.AutomationElement]::AutomationIdProperty, $val); }
        default { throw "Unsupported selector key: $key"; }
      }

      $el = $root.FindFirst([System.Windows.Automation.TreeScope]::Descendants, $cond);
      if($null -eq $el){ throw 'Element not found'; }

      return $el.Current.Name;
    }

    function WaitForElement([string]$selector, [int]$timeoutMs){
      $start = Get-Date;
      while(((Get-Date) - $start).TotalMilliseconds -lt $timeoutMs){
        try{
          $root = [System.Windows.Automation.AutomationElement]::RootElement;
          $parts = $selector.Split('=');
          if($parts.Length -lt 2){ throw 'Invalid selector format. Expected key=value'; }
          $key = $parts[0].Trim().ToLower();
          $val = ($selector.Substring($key.Length + 1)).Trim();

          $cond = $null;
          switch($key){
            'name' { $cond = New-Object System.Windows.Automation.PropertyCondition([System.Windows.Automation.AutomationElement]::NameProperty, $val); }
            'automationid' { $cond = New-Object System.Windows.Automation.PropertyCondition([System.Windows.Automation.AutomationElement]::AutomationIdProperty, $val); }
            default { throw "Unsupported selector key: $key"; }
          }
          $el = $root.FindFirst([System.Windows.Automation.TreeScope]::Descendants, $cond);
          if($null -ne $el){ return $true; }
        }catch{
          # ignore
        }
        Start-Sleep -Milliseconds 300;
      }
      return $false;
    }

    $payload = '${JSON.stringify(payload).replace(/'/g, "''")}';
    $p = $payload | ConvertFrom-Json;

    $result = [ordered]@{
      success = $true;
      action_completed = $false;
      verification_passed = $false;
      raw = $null;
    };

    try{
      switch($p.type){
        'open_app' {
          Start-Process -FilePath $p.name;
          $result.action_completed = $true;
        }
        'find_window' {
          $el = FindWindowByTitle $p.title;
          if($null -ne $el){
            $result.action_completed = $true;
            $result.raw = @{ found = $true; name = $el.Current.Name; automationId = $el.Current.AutomationId };
          } else { $result.success = $false; $result.raw = @{ found = $false }; }
        }
        'focus_window' {
          $el = FindWindowByTitle $p.title;
          $ok = FocusWindow $el;
          $result.action_completed = $ok;
          $result.verification_passed = $ok;
        }
        'click_element' {
          $ok = ClickElement $p.selector;
          $result.action_completed = $ok;
          $result.verification_passed = $ok;
        }
        'type_text' {
          $ok = TypeText $p.text;
          $result.action_completed = $ok;
          $result.verification_passed = $ok;
        }
        'press_key' {
          $ok = PressKey $p.key;
          $result.action_completed = $ok;
          $result.verification_passed = $ok;
        }
        'send_shortcut' {
          $ok = SendShortcut $p.keys;
          $result.action_completed = $ok;
          $result.verification_passed = $ok;
        }
        'read_element' {
          $txt = ReadElement $p.selector;
          $result.action_completed = $true;
          $result.verification_passed = $true;
          $result.raw = @{ text = $txt };
        }
        'wait_for_element' {
          $ok = WaitForElement $p.selector 15000;
          $result.action_completed = $ok;
          $result.verification_passed = $ok;
        }
        'verify_action' {
          $root = [System.Windows.Automation.AutomationElement]::RootElement;
          $value = $p.verification.ToLower();
          $condition = New-Object System.Windows.Automation.PropertyCondition([System.Windows.Automation.AutomationElement]::NameProperty, $value, [System.Windows.Automation.PropertyConditionFlags]::IgnoreCase);
          $elements = $root.FindAll([System.Windows.Automation.TreeScope]::Descendants, [System.Windows.Automation.Condition]::TrueCondition);
          $found = $false;
          for ($i = 0; $i -lt $elements.Count; $i++) {
            $text = $elements[$i].Current.Name;
            if ($null -ne $text -and $text.ToLower().Contains($value)) {
              $found = $true;
              break;
            }
          }
          $result.action_completed = $found;
          $result.verification_passed = $found;
          $result.raw = @{ found = $found; query = $p.verification };
        }
        default { throw "Unsupported action type: $($p.type)" }
      }
    } catch {
      $result.success = $false;
      $result.raw = @{ error = $_.Exception.Message; }; 
    }

    $result | ConvertTo-Json -Compress;
  `;

  const script = psScript
    .replace(/\r?\n/g, ' ')
    .replace(/\s+/g, ' ');

  return runPowerShell(script);
}

export async function openApp(name: string): Promise<AutomationResult> {
  return runAutomationAction({ type: 'open_app', name });
}

export async function findWindow(title: string): Promise<AutomationResult> {
  return runAutomationAction({ type: 'find_window', title });
}

export async function focusWindow(title: string): Promise<AutomationResult> {
  return runAutomationAction({ type: 'focus_window', title });
}

export async function clickElement(selector: string): Promise<AutomationResult> {
  return runAutomationAction({ type: 'click_element', selector });
}

export async function typeText(text: string): Promise<AutomationResult> {
  return runAutomationAction({ type: 'type_text', text });
}

export async function pressKey(key: string): Promise<AutomationResult> {
  return runAutomationAction({ type: 'press_key', key });
}

export async function sendShortcut(keys: string): Promise<AutomationResult> {
  return runAutomationAction({ type: 'send_shortcut', keys });
}

export async function readElement(selector: string): Promise<AutomationResult> {
  return runAutomationAction({ type: 'read_element', selector });
}

export async function waitForElement(selector: string): Promise<AutomationResult> {
  return runAutomationAction({ type: 'wait_for_element', selector });
}

export async function verifyAction(verification: string): Promise<AutomationResult> {
  return runAutomationAction({ type: 'verify_action', verification });
}

