---
"@thestudioxi/webmcp": minor
---

Realign browser WebMCP polyfill with current specification surfaces: install `document.modelContext` as the primary surface (per `webmcp-types@0.2.1`, following `navigator.modelContext` deprecation in Chrome 150 and removal in Chrome 152), add forward-compatible `window.toolManager` support for the Dec 24, 2026 spec draft sharing the same tool registry, preserve `navigator.modelContext` as a backwards-compatible fallback without overwriting native implementations, add spec-shaped `registerTool`/`getTools`/`executeTool`/`waitForToolsUntil` APIs and `getModelContext()` resolver, and enforce offline spec drift auditing in CI.
