# VISION.md — Project Vision & Spec Alignment

## Mission

**agent-WebMCP** (`@thestudioxi/webmcp`) is an open-source, AI-native TypeScript SDK and runtime bridge designed to make web content, browser extensions, and web applications seamlessly accessible to autonomous AI agents.

Our goal is to be the **de facto production SDK, framework adapter layer, and polyfill engine** for the Web Model Context Protocol (WebMCP) ecosystem.

---

## Relationship with the W3C WebMCP Standard

The **W3C Web Machine Learning Community Group** incubates the official WebMCP specification at [`webmachinelearning/webmcp`](https://github.com/webmachinelearning/webmcp).

```
┌─────────────────────────────────────────────────────────────────────────┐
│                    W3C WebML CG (Specification)                        │
│        • document.modelContext (webmcp-types@0.2.1 primary surface)    │
│        • window.toolManager (Dec 24, 2026 specification draft)         │
│        • Declarative <form toolname="..."> schema attributes           │
│        • Native browser & security specs                                │
└────────────────────────────────────┬────────────────────────────────────┘
                                     │ Specs & Types (webmcp-types)
                                     ▼
┌─────────────────────────────────────────────────────────────────────────┐
│                  @thestudioxi/webmcp (SDK & Polyfill)                   │
│  ┌───────────────────────────────────────────────────────────────────┐  │
│  │ 1. Standard Polyfill & Compliance Layer                           │  │
│  │    • Primary document.modelContext polyfill (webmcp-types@0.2.1)  │  │
│  │    • Forward-compatible window.toolManager (Dec 24, 2026 draft)   │  │
│  │    • Legacy navigator.modelContext fallback (pre-Chrome 152)      │  │
│  │    • Parses W3C declarative form tool attributes                  │  │
│  │    • Offline spec drift audit enforced in CI (check:spec-drift)   │  │
│  └───────────────────────────────────────────────────────────────────┘  │
│  ┌───────────────────────────────────────────────────────────────────┐  │
│  │ 2. Production Developer Ergonomics & Ecosystem                    │  │
│  │    • Bi-directional transports (MessageChannel, WebSocket, HTTP)  │  │
│  │    • Zero-config Framework Adapters (Vercel AI, Express, Hono)    │  │
│  │    • Agent Client & Server bridges for Node, Bun, & Desktop       │  │
│  └───────────────────────────────────────────────────────────────────┘  │
└─────────────────────────────────────────────────────────────────────────┘
```

### Browser API Surface Alignment

- **`document.modelContext` (current primary surface)**: Matches [`webmcp-types@0.2.1`](https://www.npmjs.com/package/webmcp-types) (`registerTool(tool, options?)`, `getTools()`, `executeTool()`, `waitForToolsUntil()`, and `EventTarget` events). Replaces `navigator.modelContext`, which was deprecated in Chrome 150 and removed in Chrome 152.
- **`window.toolManager` (Dec 24, 2026 draft, forward-compatible)**: Exposes `registerTool(tool, options?)` (accepting `naturalLanguageProperties` + `execute`) and `waitForToolsUntil(promise)` backed by the same shared tool registry.
- **`navigator.modelContext` (legacy fallback)**: Reused if already present on older browsers without `document.modelContext`, or mirrored for backwards compatibility without overwriting any native implementation.

### Dual-Track Evolution Strategy

1. **Strict Spec Track (Standards Compliance)**
   - Maintain compatibility with official W3C WebMCP spec drafts and [`webmcp-types`](https://www.npmjs.com/package/webmcp-types), verified on every PR by the offline `bun run check:spec-drift` CI audit.
   - Provide a browser polyfill so web applications can target `document.modelContext` (and prepare for `window.toolManager`) today without breaking legacy `navigator.modelContext` integrations.
   - Parse and convert W3C declarative HTML `<form>` attributes into registered MCP tools on the resolved primary context.

2. **Ecosystem & Ergonomics Track (Developer Enablement)**
   - Provide framework adapters (`@thestudioxi/webmcp-adapter-*`) for popular web frameworks (Vercel AI SDK, Hono, Express, NestJS).
   - Support bi-directional multi-environment transports (`MessageChannel`, `WebSocket`, `HTTP/SSE`) so agents can run in Node.js, Bun, browser extensions, or remote servers.
   - Act as an active feedback loop to the W3C WebML CG by identifying real-world gaps, edge cases, and developer experience friction.

---

## Core Pillars

1. **Zero-Lock-in & Standard-First**: Built around open protocols (MCP, W3C WebMCP, JSON-RPC 2.0).
2. **Zero Overhead & Lightweight**: Core SDK has zero runtime dependencies, sub-10ms serialization overhead, and full Bun/TypeScript support.
3. **Framework Agnostic**: Works out of the box with React, Next.js, Vue, Angular, Svelte, or vanilla HTML/JS.
4. **Agent Ready**: Pre-built integration with popular AI agent frameworks (Vercel AI SDK, LangChain, Pi Agent / DeepAgent).

---

## Long-Term Roadmap & Spec Alignment

- **Phase 1**: Decoupled core SDK, zero-dependency transports, framework adapters, and VitePress interactive docs.
- **Phase 2 (Current)**: W3C `document.modelContext` primary browser polyfill, forward-compatible `window.toolManager` support, legacy `navigator.modelContext` fallback, declarative HTML form parser, and offline CI spec drift audit (`bun run check:spec-drift`).
- **Phase 3**: Chrome Extension MV3 background bridge & cross-origin iframe security sandbox.
- **Phase 4**: Expanded W3C conformance test suite tracking upstream spec milestones.
