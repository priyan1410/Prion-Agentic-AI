# Prion AI (v2.0) — Project Overview

**Prion AI** is an autonomous, agentic desktop assistant engineered specifically for **Microsoft Windows (10/11)**. Operating as an intelligent OS overlay, it translates human natural language intent into low-level operating system actions, browser automation, app lifecycle management, persistent memory recall, and multi-modal voice processing.

---

## 1. System Architecture

Prion AI is built on a **3-tier architecture**:

```
+-------------------------------------------------------------------------------+
|                      ELECTRON MAIN PROCESS (Desktop Shell)                     |
|           (Global hotkeys, system tray, window bounds, transparent overlay)     |
+-------------------------------------------------------------------------------+
                                      │  IPC / Context Bridge
                                      ▼
+-------------------------------------------------------------------------------+
|                       REACT 19 + VITE GUI (Frontend)                          |
|         (Floating Orb, Morphing Chat Panel, Framer Motion, Zustand Stores)     |
+-------------------------------------------------------------------------------+
                                      │  HTTP / REST / WebSockets / SSE
                                      ▼
+-------------------------------------------------------------------------------+
|                      FASTAPI BACKEND CORE (Python 3.13+)                       |
|  • 15-Stage Reasoning & Planning Engine                                       |
|  • 3-Tier LLM Router (Regex Direct Match -> Local Ollama -> Cloud OpenRouter) |
|  • 14-Level Windows Application Discovery Hierarchy                           |
|  • Windows UI Automation & Browser Controller (Playwright/Chrome Debug)       |
|  • Long-Term Vector Memory & SQLite Storage (ChromaDB + SQLite)               |
|  • Whisper Voice STT & Audio Processing                                       |
+-------------------------------------------------------------------------------+
```

---

## 2. Key Features

### 🧠 15-Stage Cognitive Reasoning Pipeline
Every user request passes through a structured 15-stage reasoning sequence:
1. **Receive & Parse** $\rightarrow$ 2. **Identify Goal** $\rightarrow$ 3. **Identify Constraints** $\rightarrow$ 4. **Gather Context** $\rightarrow$ 5. **Estimate Complexity** $\rightarrow$ 6. **Assess Confidence** $\rightarrow$ 7. **Determine Permissions** $\rightarrow$ 8. **Select Strategy** $\rightarrow$ 9. **Generate Plan** $\rightarrow$ 10. **Select Tools** $\rightarrow$ 11. **Execute** $\rightarrow$ 12. **Verify** $\rightarrow$ 13. **Recover** $\rightarrow$ 14. **Learn** $\rightarrow$ 15. **Respond**

Confidence thresholds govern safety (e.g., 95%+ executes automatically; <60% triggers targeted user clarification).

### ⚡ 3-Tier Multi-Modal Routing
- **Level 1 — Direct Match (<10ms):** Fast regex matching intercepts routine tasks (volume, screenshots, media control, system specs) with zero LLM overhead.
- **Level 2 — Local LLM:** Local, private execution via **Ollama** (Llama 3.2, Mistral, etc.).
- **Level 3 — Cloud LLM:** High-reasoning cloud fallback via **OpenRouter** (Claude 3.5, Gemini, GPT-4o).

### 🔍 14-Level Windows Application Launcher
Finds and activates applications via:
1. Running Processes $\rightarrow$ 2. App Cache $\rightarrow$ 3. User Custom Aliases $\rightarrow$ 4. Registry (`HKCU`) $\rightarrow$ 5. Registry (`HKLM`) $\rightarrow$ 6. UWP Store Apps (`AppsFolder`) $\rightarrow$ 7. Start Menu Shortcuts $\rightarrow$ 8. Desktop Shortcuts $\rightarrow$ 9. PWAs $\rightarrow$ 10. Windows Search Index $\rightarrow$ 11. Winget Auto-Installer $\rightarrow$ 12. Web Fallback.

### 🛡️ 3-Tier Safety & Security Model
- **Tier 1 (Safe):** Read system metrics, check active tabs, query memory (*No confirmation needed*).
- **Tier 2 (Sensitive):** Launch apps, adjust volume, write notes (*Automatic execution with UI indicator*).
- **Tier 3 (Critical):** Process termination, file deletion, shell execution, registry changes (*Explicit user confirmation required*).

### 🎨 Fluid Morphing Interface
- **Floating Orb Overlay:** Stays docked/floating on the desktop with click-through transparency and smooth animations.
- **Morphing Chat Panel:** Expands on hotkey/click into a full glassmorphic chat interface with code syntax highlighting and markdown streaming.

### 🎙️ Voice & System Automation
- **Whisper STT:** Local speech-to-text integration with push-to-talk / wake word capability.
- **Deep Windows OS Control:** Process management (`psutil`, `pywin32`, `pywinauto`), display settings, volume controls, and Chrome/Edge browser automation.
- **Persistent Memory:** SQLite database (`prion_memory.db`) + ChromaDB vector embeddings for contextual memory and recall.

---

## 3. Technologies Used

### Frontend & Desktop Shell
| Layer | Technologies |
| :--- | :--- |
| **Desktop Shell** | [Electron 34](file:///c:/Projects/VsCode/Prion%20AI/apps/desktop/package.json), TypeScript 5.7, Node.js, `electron-store`, `electron-builder` |
| **UI Framework** | [React 19](file:///c:/Projects/VsCode/Prion%20AI/apps/frontend/package.json), Vite 6, TailwindCSS 4 |
| **Animations** | Framer Motion 12 |
| **State Management** | Zustand 5, TanStack Query 5 |
| **UI Components** | Radix UI primitives, Lucide React icons, React Markdown, React Syntax Highlighter |

### Backend & AI Core
| Layer | Technologies |
| :--- | :--- |
| **Backend Framework** | [Python 3.13+](file:///c:/Projects/VsCode/Prion%20AI/python/pyproject.toml), FastAPI, Uvicorn, Pydantic v2 |
| **Windows Automation** | `pywin32`, `pywinauto`, `psutil` |
| **Speech Recognition** | OpenAI Whisper, PyAudio |
| **Vision / OCR** | Pillow, PyTesseract |
| **Storage & Memory** | SQLite (`aiosqlite`), ChromaDB (Vector Store) |
| **LLM Integrations** | Ollama (Local LLM), OpenRouter / OpenAI API (Cloud LLM), HTTPX, aiohttp |

---

## 4. How to Run

To start all services (FastAPI backend + Vite frontend + Electron overlay):

In **PowerShell**, run:
```powershell
.\start_v2.bat
```
*(Note: In PowerShell, use `.\start_v2.bat` or `start_v2.bat` instead of `.start_v2.bat`)*

Or in **Command Prompt (cmd)**:
```cmd
start_v2.bat
```
