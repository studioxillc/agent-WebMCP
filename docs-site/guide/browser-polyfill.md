# Browser Polyfill & API Surfaces

`@thestudioxi/webmcp` includes a lightweight browser polyfill (`injectWebMCPPolyfill`), a surface resolver (`getModelContext`), and a declarative HTML attribute parser (`parseDeclarativeTools`) so web applications can register tools consistently across browser versions and evolving W3C WebMCP specifications.

## WebMCP Browser API Surfaces

The WebMCP browser API has evolved across three surfaces. `@thestudioxi/webmcp` supports all three cleanly without overwriting any native implementation provided by the browser:

| Surface | Role | Specification Reference |
|---|---|---|
| `document.modelContext` | **Current primary surface** | [`webmcp-types@0.2.1`](https://www.npmjs.com/package/webmcp-types). Replaces `navigator.modelContext`, which was deprecated in Chrome 150 and removed in Chrome 152. |
| `window.toolManager` | **Forward-compatible / experimental** | Dec 24, 2026 [`webmachinelearning/webmcp`](https://github.com/webmachinelearning/webmcp) specification draft (`ToolManager` with `registerTool` and `waitForToolsUntil`). |
| `navigator.modelContext` | **Legacy fallback** | Pre-Chrome 152 location kept for backwards compatibility with older browsers and existing code. |

### Native-First Preservation

`injectWebMCPPolyfill(targetWindow?)` **never** overwrites a native `document.modelContext`, `window.toolManager`, or `navigator.modelContext`:

- If native `document.modelContext` is present, it is reused directly.
- If `document.modelContext` is absent but a legacy `navigator.modelContext` already exists, that legacy instance is reused.
- If neither exists, `WebMCPPolyfill` is installed on `document.modelContext` (primary), a forward-compatible `window.toolManager` sharing the same tool registry is exposed on `window`, and `navigator.modelContext` is mirrored as a legacy fallback. If a native `window.toolManager` already exists, it is preserved and tool registrations are bridged to it.

## Primary Surface: `document.modelContext`

Install the polyfill and register tools using the `webmcp-types@0.2.1` spec-shaped API:

```ts
import { injectWebMCPPolyfill } from '@thestudioxi/webmcp';

const modelContext = injectWebMCPPolyfill();
const abortController = new AbortController();

// Register a tool with spec shape (`execute` callback + optional `AbortSignal`)
await modelContext.registerTool(
  {
    name: 'search_docs',
    title: 'Search Documentation',
    description: 'Searches documentation pages by query string',
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Search query' },
      },
      required: ['query'],
    },
    outputSchema: {
      type: 'object',
      properties: {
        matches: { type: 'array', items: { type: 'string' } },
      },
    },
    annotations: { readOnlyHint: true },
    execute: async (input, { signal }) => {
      if (signal.aborted) throw new Error('Aborted');
      return { matches: [`Result for ${input.query}`] };
    },
  },
  { signal: abortController.signal }
);

// Wait for asynchronous tool registration before consumers read tools
modelContext.waitForToolsUntil(Promise.resolve());

// Discover and execute registered tools
const tools = await modelContext.getTools();
const serializedOutput = await modelContext.executeTool(tools[0], { query: 'polyfill' });

// Unregister via AbortSignal
abortController.abort();
```

`WebMCPPolyfill` extends `EventTarget` and dispatches `toolchange`, `toolactivated`, and `toolcancel` events.

## Forward-Compatible Surface: `window.toolManager` (Experimental)

The Dec 24, 2026 W3C WebMCP specification draft defines `window.toolManager` (`registerTool` and `waitForToolsUntil`), where tool metadata lives under `naturalLanguageProperties`.

When `injectWebMCPPolyfill()` runs, it exposes a forward-compatible `window.toolManager` backed by the **same tool registry** as `document.modelContext`:

```ts
import { injectWebMCPPolyfill } from '@thestudioxi/webmcp';

injectWebMCPPolyfill();

await window.toolManager!.registerTool({
  name: 'add_to_cart',
  naturalLanguageProperties: {
    title: 'Add to Cart',
    description: 'Adds an item to the shopping cart',
    inputSchema: {
      type: 'object',
      properties: { sku: { type: 'string' } },
      required: ['sku'],
    },
    outputSchema: {
      type: 'object',
      properties: { cartCount: { type: 'number' } },
    },
    annotations: { effectHint: 'modifies' },
  },
  execute: async ({ sku }) => ({ cartCount: 1, sku }),
});
```

Tools registered via `window.toolManager.registerTool()` are immediately visible through `document.modelContext.getTools()` and legacy `listTools()`.

## Resolving the Active Surface: `getModelContext()`

Use `getModelContext(targetWindow?)` to inspect and retrieve the active browser surface in specification priority order:

1. `'document.modelContext'` — native `document.modelContext`
2. `'window.toolManager'` — native `window.toolManager`
3. `'navigator.modelContext'` — native legacy `navigator.modelContext`
4. `'polyfill'` — `@thestudioxi/webmcp` polyfill installed on `targetWindow`

```ts
import { getModelContext } from '@thestudioxi/webmcp';

const { context, surface } = getModelContext();
console.log('Active WebMCP surface:', surface);
```

## Legacy Compatibility (`navigator.modelContext`)

Existing code that relies on the earlier two-argument `registerTool(definition, handler)` signature, `unregisterTool(name)`, `listTools()`, `callTool(name, params)`, or `navigator.modelContext` continues to work without breaking changes:

```ts
const mc = injectWebMCPPolyfill();

mc.registerTool(
  {
    name: 'ping',
    description: 'Returns pong',
    inputSchema: { type: 'object', properties: {} },
  },
  async () => ({ reply: 'pong' })
);

const result = await mc.callTool('ping');
mc.unregisterTool('ping');
```

## Declarative HTML Attributes

`parseDeclarativeTools()` scans the DOM for elements with `toolname`, `tooldescription`, and `toolparam` attributes and registers them onto the resolved primary WebMCP context:

```ts
import { parseDeclarativeTools } from '@thestudioxi/webmcp';

const tools = parseDeclarativeTools({ root: document });
```

## Automated Spec Drift Check in CI

This repository runs an offline specification drift audit in GitHub Actions CI (`bun run check:spec-drift`) on every push and pull request. The audit verifies:

- `document.modelContext` is installed as primary, `window.toolManager` is exposed, and `navigator.modelContext` is preserved as a fallback without overwriting native implementations.
- Required method signatures, arities, Promise return types, `AbortSignal` unregistration, and shared registry behavior conform to `webmcp-types@0.2.1` (parsed directly from `node_modules/webmcp-types/index.d.ts` when installed, or checked against the offline contract in `scripts/webmcp-spec-contract.json`) and the Dec 24, 2026 `window.toolManager` draft.
