---
name: webmcp-spec-sync
description: Guidelines and procedure for syncing @thestudioxi/webmcp with the official W3C WebML CG WebMCP specification (webmachinelearning/webmcp), auditing spec drift, and patching gaps or polyfills.
---

# WebMCP Specification Synchronization & Patching Skill

Use this skill when auditing, implementing, or updating `@thestudioxi/webmcp` to align with the official W3C WebMCP specification (`webmachinelearning/webmcp`) and `webmcp-types`.

## Scope & Purpose

The official W3C WebMCP specification is hosted at [`webmachinelearning/webmcp`](https://github.com/webmachinelearning/webmcp).

Current browser API surfaces tracked by `@thestudioxi/webmcp`:
- **`document.modelContext`** — current primary surface per `webmcp-types@0.2.1` (`registerTool`, `getTools`, `executeTool`, `waitForToolsUntil`, `EventTarget` events). `navigator.modelContext` was deprecated in Chrome 150 and removed in Chrome 152.
- **`window.toolManager`** — forward-compatible / experimental Dec 24, 2026 `webmachinelearning/webmcp` spec draft (`registerTool` with `naturalLanguageProperties`, `waitForToolsUntil`).
- **`navigator.modelContext`** — legacy fallback retained without overwriting native browser implementations.

This skill guides AI assistants through:
1. **Auditing Spec Drift**: Comparing current SDK types and polyfill surfaces (`packages/sdk/src/frontend/polyfill.ts`, `packages/sdk/src/types/`) against `webmcp-types`, `scripts/webmcp-spec-contract.json`, and `webmachinelearning/webmcp` drafts via `bun run check:spec-drift`.
2. **Proactive Polyfilling**: Maintaining browser shims (`document.modelContext` primary, `window.toolManager` forward-compatible draft, `navigator.modelContext` legacy fallback, and declarative `<form toolname="...">` attribute parsers) ahead of universal native browser support.
3. **Patching Upstream Issues**: Creating resilient compatibility layers without colliding with `webmcp-types` global declarations.
4. **Verification & Tests**: Validating that shims and polyfills pass `bun run check:spec-drift`, `bun run check`, and `bun test` without introducing breaking changes.

---

## Synchronization Checklist

### Step 1: Spec Audit
When requested to check alignment with the W3C WebMCP spec:
- Inspect W3C spec repository (`webmachinelearning/webmcp`):
  - `index.bs` (Bikeshed specification source, including `Window.toolManager` / `ToolManager`)
  - `declarative-api-explainer.md` (HTML `<form>` attributes)
  - Open Issues & PRs for upcoming API revisions
- Check official type package: `webmcp-types` on npm (`Document.modelContext` / `WebMCP.ModelContext`).
- Compare with `@thestudioxi/webmcp` definitions and contract:
  - `packages/sdk/src/frontend/polyfill.ts`
  - `packages/sdk/src/frontend/declarative.ts`
  - `packages/sdk/src/types/index.ts`
  - `scripts/webmcp-spec-contract.json`
  - `scripts/check-spec-drift.ts`

### Step 2: Implementation of Shims & Polyfills
When a new spec feature or gap is identified:
- **Browser Polyfill (`document.modelContext`, `window.toolManager`, legacy `navigator.modelContext`)**:
  - Install on `document.modelContext` as the primary surface when missing, expose `window.toolManager` sharing the same registry, and keep `navigator.modelContext` as a legacy fallback.
  - Never overwrite a native `document.modelContext`, `window.toolManager`, or `navigator.modelContext`.
  - Keep `getModelContext()` resolving in order: `document.modelContext` → `window.toolManager` → `navigator.modelContext` → `polyfill`.
  - Guard global TypeScript augmentations so installing `webmcp-types` alongside `@thestudioxi/webmcp` never triggers declaration conflicts.
- **Declarative Form Parser**:
  - Parse `<form toolname="..." tooldescription="...">` and `<input toolparam="...">` attributes and register them onto the resolved primary WebMCP context.

### Step 3: Patching Gaps Before Upstream Fixes
If a spec proposal or `webmcp-types` contains an unresolved issue:
1. Document the gap in `docs/architecture/` as an ADR or compatibility record.
2. Implement a defensive runtime check in `@thestudioxi/webmcp` (e.g., fallback schema parsing, permissive parameter handling).
3. Ensure backwards compatibility with earlier versions of the SDK.

### Step 4: Verification
Before committing spec sync updates:
```bash
# 1. Run offline spec drift audit
bun run check:spec-drift

# 2. Run type checking across workspace
bun run check

# 3. Run unit and integration tests
bun test

# 4. Build docs site to verify guides & API reference
cd docs-site && bun run build
```

---

## Upstream Feedback Protocol

If during spec sync an issue, edge case, or ambiguity in the W3C spec is found:
- Draft a concise issue description detailing the problem, reproduction code, and proposed fix.
- Present the draft to the project maintainers before submitting upstream to `webmachinelearning/webmcp`.
