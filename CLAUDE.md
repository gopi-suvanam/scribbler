# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

Scribbler is a browser-based JavaScript notebook. There is **no Node.js, no TypeScript, no build step, no bundler**. Everything is plain HTML, CSS, and vanilla JavaScript served as static files. Do not introduce npm dependencies, require/import from npm packages, or build tooling.

## Running Locally

Serve the project root with any static file server:
```bash
npx serve          # Node.js option
python -m http.server  # Python option
```
Then open `http://localhost:3000` (or whatever port) in a browser. There are no tests, no linter, and no CI pipeline.

## Architecture

### Two-page sandboxed design

The app is split across two HTML pages for security isolation:

- **index.html** — Parent wrapper. Contains the menu bar, footer, and an `<iframe>` pointing to `sandbox.html`. Handles file I/O (GitHub, GitLab, IndexedDB), URL routing, and top-level UI.
- **sandbox.html** — Runs inside a sandboxed iframe (`allow-scripts allow-downloads allow-top-navigation allow-popups allow-modals`). This is where the actual notebook lives: cells, CodeMirror editors, and code execution.

Parent ↔ iframe communication uses **`postMessage`** via the `action` field. Key actions: `sandbox.loadJSNB`, `sandbox.getNB`, `sandbox.getHTML`, `sandbox.runAll`, `sandbox.insertCell`.

### Script loading (not ES modules)

All JS files are plain `<script>` tags — **not** ES modules. They share a global scope and expose their APIs via `window` globals.

**index.html loads:**
- `js/libs.js` — `scrib.*` shared utilities (show, getDom, loadScript, markdownToJSNB, blankNB template, etc.)
- `js/controller.js` — Notebook load/save/export, versioning, iframe messaging, keyboard shortcuts
- `js/github.js` — GitHub API (token in `localStorage['gh-token']`)
- `js/gitlab.js` — GitLab API (token in `localStorage['gitlab-token']`)
- `js/local-storage.js` — IndexedDB persistence (DB: "Scribbler", store: "FileSystem")
- `js/modal.js` — Modal dialogs (PICO CSS pattern)
- `js/ai-coder.js` — WebLLM-based AI code generation
- `js/api-wrapper.js` — Unified AI API wrapper (Google AI, OpenAI, Groq) exposed as `APIWrapper`
- `js/marked.min.js` — Markdown parser (vendored global)

**sandbox.html loads:**
- `js/libs.js` — shared `scrib.*` API
- `js/sandbox-controller.js` — Cell CRUD, CodeMirror setup, notebook serialization, exposed as `sandbox` global
- `js/web-worker.js` — Web Worker source code (defines `webWorkerCode` function)
- `js/worker-wrapper.js` — Code evaluation, special directive handling, exposed as `worker` global
- `js/marked.min.js` — Markdown parser
- `js/sandbox-ai-controller.js` — AI query bridge (sandbox → parent)

**`js/secrets.js`** — `getSecret`/`setSecret`/`getAPIKey`/`setAPIKey` helpers for `localStorage`-based credential storage (loaded where needed).

### Code execution

User code runs in the browser via `(0,eval)(code)` (indirect eval, global scope). Top-level `await` is supported (wrapped in async IIFE). Special cell directives parsed by `worker-wrapper.js`:
- `//>html` — render cell content as raw HTML
- `//>md` — render as Markdown
- `//>css` — inject as `<style>` block
- `//>module` — inject as `<script type="module">`
- `//>` — AI query cell

### Notebook format (.jsnb)

`.jsnb` files are JSON:
```json
{
  "metadata": { "name": "...", "language_info": { "name": "JavaScipt", "version": "8.0" } },
  "jsnbversion": "v0.1",
  "cells": [
    { "code": "...", "type": "code|html", "status": "...", "output": "..." }
  ],
  "source": "https://...",
  "run_on_load": false
}
```
Cell types: `"code"` (JavaScript) and `"html"` (rendered HTML/Markdown).

### URL routing

The hash fragment determines what to load:
- `#./path/to/file.jsnb` — relative path
- `#https://...` — raw URL
- `#github:user/repo/path` — GitHub file
- `#gitlab:projectId/path` — GitLab file
- `#local:id` — IndexedDB stored notebook

### UI components

HTML fragments in `components/` are loaded dynamically via the `<html-component data="...">` custom element (defined in `sandbox-controller.js`). Styling uses **PICO CSS** (`css/pico.min.css`) plus custom styles (`css/style.css`). The code editor is **CodeMirror** (vendored in `codemirror/`).

### Vendored dependencies

All external libraries are committed to the repo (no CDN required for core functionality):
- `codemirror/` — Code editor
- `css/pico.min.css` — CSS framework
- `js/marked.min.js` — Markdown parser

Plotly and DI-Libs are loaded from CDN at runtime for visualization.

## Conventions

- **Branches**: `feature/`, `bugfix/`, `docs/`, `modified/`, `other/`
- **Commits**: `feat:`, `fix:`, `docs:`, `mod:`, `chore:` prefixes
