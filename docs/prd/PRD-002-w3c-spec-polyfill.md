# PRD-002: W3C WebMCP Standard Polyfill & Declarative HTML Attributes

- **Status**: Active (Phase 2 — Realigned to `document.modelContext` & Dec 24, 2026 `window.toolManager` draft)
- **Target Version**: v0.4.0+
- **Primary Package**: `@thestudioxi/webmcp`
- **Spec Repository**: [`webmachinelearning/webmcp`](https://github.com/webmachinelearning/webmcp)

## Problem Statement

The W3C Web Machine Learning Community Group is actively evolving the WebMCP browser API:

- The published [`webmcp-types@0.2.1`](https://www.npmjs.com/package/webmcp-types) package exposes **`document.modelContext`** (`WebMCP.ModelContext`) and does not declare `navigator.modelContext`.
- Chrome 150 deprecated and Chrome 152 removed the earlier **`navigator.modelContext`** location.
- The Dec 24, 2026 specification draft in `webmachinelearning/webmcp` introduces **`window.toolManager`** (`ToolManager` with `registerTool(tool, options?)` using `naturalLanguageProperties` and `waitForToolsUntil(promise)`).

Web application developers need a lightweight, native-first polyfill that targets `document.modelContext` as the primary surface today, offers forward-compatible `window.toolManager` support, and preserves backwards compatibility for legacy `navigator.modelContext` code without overwriting native browser APIs.

## Goals

1. **Primary Browser Polyfill (`document.modelContext`)**: Implement `document.modelContext` matching `webmcp-types@0.2.1` (`registerTool`, `getTools`, `executeTool`, `waitForToolsUntil`, `AbortSignal` unregistration, and `EventTarget` events).
2. **Forward-Compatible Draft Surface (`window.toolManager`)**: Expose an experimental `window.toolManager` shim matching the Dec 24, 2026 spec draft and sharing the same tool registry as `document.modelContext`.
3. **Legacy Fallback (`navigator.modelContext`)**: Reuse an existing legacy `navigator.modelContext` when `document.modelContext` is absent; otherwise mirror the polyfill onto `navigator.modelContext` and preserve legacy helper methods (`unregisterTool`, `listTools`, `callTool`, and two-arg `registerTool(definition, handler)`).
4. **Declarative Form Parser**: Parse DOM elements with `toolname`, `tooldescription`, and `toolparam` attributes and register them onto the resolved primary WebMCP context.
5. **Automated Offline Spec Drift Audit**: Enforce surface and signature compliance in GitHub Actions CI via `bun run check:spec-drift`.

## Requirements

### Functional

1. **Surface Injection & Resolution**:
   - `injectWebMCPPolyfill(targetWindow?)` installs on `document.modelContext` (primary), exposes `window.toolManager` (forward-compatible), and mirrors `navigator.modelContext` (legacy fallback) without ever overwriting existing native implementations.
   - `getModelContext(targetWindow?)` returns `{ context, surface }` preferring `'document.modelContext'`, then `'window.toolManager'`, then `'navigator.modelContext'`, then `'polyfill'`.

2. **`document.modelContext` Spec-Shaped API (`webmcp-types@0.2.1`)**:
   - `registerTool(tool, options?)`: accepts `{ name, title?, description, inputSchema?, outputSchema?, execute, annotations? }` and `{ signal?, exposedTo? }`, returns `Promise<void>`, and unregisters when `options.signal` aborts. Also keeps accepting legacy `registerTool(definition, handler)`.
   - `getTools(options?)`: returns `Promise<SpecTool[]>`, waiting for any pending `waitForToolsUntil()` promises.
   - `executeTool(tool, inputObject?, options?)`: executes the registered tool snapshot and returns `Promise<string>`.
   - `waitForToolsUntil(promise)`: defers tool discovery until readiness promises settle.
   - `EventTarget` support with `toolchange`, `toolactivated`, and `toolcancel` events.

3. **Forward-Compatible `window.toolManager` API (Dec 24, 2026 Draft)**:
   - `window.toolManager.registerTool(tool, options?)` accepting `{ name, naturalLanguageProperties?: { title?, description, inputSchema, outputSchema?, annotations? }, execute }` and `{ signal?, exposedToOrigins?, composedUnderAncestorOrigins? }`, returning `Promise<undefined>` and writing into the shared tool registry.
   - `window.toolManager.waitForToolsUntil(promise)` sharing the readiness queue.

4. **Legacy Convenience API**:
   - `unregisterTool(name)`, `listTools()`, and `callTool(name, params)` remain supported for existing SDK consumers.

5. **Declarative HTML Attribute Parser**:
   - Query selector for `<form toolname="...">` or any element with `toolname` attributes.
   - Extract `tooldescription` and input `<input toolparam="...">` parameters.
   - Register discovered tools onto the resolved primary WebMCP context (`document.modelContext` / `window.toolManager` / `navigator.modelContext` / polyfill).

6. **Upstream Compatibility & Automated Spec Drift Audit**:
   - Guard global TypeScript augmentations so installing `webmcp-types` alongside `@thestudioxi/webmcp` produces no declaration conflicts.
   - Run `bun run check:spec-drift` in `.github/workflows/ci.yml` completely offline: parse `node_modules/webmcp-types/index.d.ts` when installed, or validate against the checked-in `scripts/webmcp-spec-contract.json` contract, and verify runtime injection, method arities, Promise contracts, and shared-registry behavior.

### Non-Functional

- **Tree-Shakeable**: Polyfill module remains tree-shakeable for applications that only import client/server SDK logic.
- **Native-First Safety**: Never overwrite a native `document.modelContext`, `window.toolManager`, or `navigator.modelContext`.
- **Tests**: Unit tests covering all three surfaces, native preservation, `AbortSignal` unregistration, shared registry behavior, declarative DOM parsing, and legacy backwards compatibility.
- **CI Validation**: Automated PR checks (`bun run check:spec-drift`, `bun run check`, `bun test`, `bun run build`) ensuring zero spec drift.
