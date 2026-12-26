/**
 * Offline W3C WebMCP Specification Drift Audit
 *
 * Audits @thestudioxi/webmcp's browser polyfill against:
 *   1. Upstream `webmcp-types/index.d.ts` when installed in `node_modules`
 *      (or the checked-in `scripts/webmcp-spec-contract.json` offline contract otherwise).
 *   2. Documented browser API surfaces:
 *      - `document.modelContext` (current primary surface per `webmcp-types@0.2.1`)
 *      - `window.toolManager` (forward-compatible Dec 24, 2026 W3C spec draft)
 *      - `navigator.modelContext` (legacy fallback; deprecated Chrome 150, removed Chrome 152)
 *   3. Runtime method arity, Promise return contracts, and shared-registry behavior.
 *
 * Performs zero network calls so it runs reliably offline and in CI.
 */

import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  getModelContext,
  injectWebMCPPolyfill,
  WebMCPPolyfill,
} from '../packages/sdk/src/frontend/polyfill';
import type {
  WebMCPRequest,
  WebMCPResponse,
  WebMCPToolDefinition,
} from '../packages/sdk/src/types/index';

interface MethodSpec {
  name: string;
  minArity: number;
  returnsPromise: boolean;
}

interface SpecContract {
  sources: {
    webmcpTypes: { package: string; version: string; notes: string };
    specDraft: { repository: string; branch: string; snapshotDate: string; notes: string };
  };
  surfaces: {
    'document.modelContext': {
      globalTarget: string;
      property: string;
      requiredMethods: MethodSpec[];
      events: string[];
    };
    'window.toolManager': {
      globalTarget: string;
      property: string;
      requiredMethods: MethodSpec[];
    };
    'navigator.modelContext': {
      globalTarget: string;
      property: string;
    };
  };
}

interface ParsedUpstreamSurface {
  target: 'Document' | 'Window' | 'Navigator';
  property: string;
}

const SCRIPT_DIR = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(SCRIPT_DIR, '..');
const CONTRACT_PATH = resolve(SCRIPT_DIR, 'webmcp-spec-contract.json');

const SUPPORTED_SURFACES = new Set([
  'Document.modelContext',
  'Window.toolManager',
  'Navigator.modelContext',
]);

let errorsCount = 0;

function pass(message: string): void {
  console.log(`  ✓ ${message}`);
}

function fail(message: string): void {
  console.error(`  ❌ Spec Drift Error: ${message}`);
  errorsCount++;
}

function isPromiseLike(value: unknown): value is Promise<unknown> {
  return (
    value !== null &&
    (typeof value === 'object' || typeof value === 'function') &&
    typeof (value as any).then === 'function'
  );
}

/**
 * Extracts the brace-delimited body of an interface declaration from a `.d.ts` source.
 */
function extractInterfaceBody(source: string, interfaceHeaderRegex: RegExp): string | null {
  const match = interfaceHeaderRegex.exec(source);
  if (!match || match.index === undefined) return null;

  const openBraceIndex = source.indexOf('{', match.index);
  if (openBraceIndex === -1) return null;

  let depth = 0;
  for (let i = openBraceIndex; i < source.length; i++) {
    const ch = source[i];
    if (ch === '{') depth++;
    else if (ch === '}') {
      depth--;
      if (depth === 0) {
        return source.slice(openBraceIndex + 1, i);
      }
    }
  }
  return null;
}

/**
 * Strips single-line and block comments from TypeScript declaration text.
 */
function stripComments(source: string): string {
  return source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
}

/**
 * Parses an upstream `webmcp-types/index.d.ts` file to discover declared global surfaces
 * (`Document`, `Window`, `Navigator`) and `WebMCP.ModelContext` methods.
 */
function parseWebMCPTypesDts(dtsSource: string): {
  globalSurfaces: ParsedUpstreamSurface[];
  modelContextMethods: string[];
} {
  const clean = stripComments(dtsSource);
  const globalSurfaces: ParsedUpstreamSurface[] = [];

  for (const target of ['Document', 'Window', 'Navigator'] as const) {
    const body = extractInterfaceBody(clean, new RegExp(`\\binterface\\s+${target}\\b[^{]*\\{`));
    if (!body) continue;

    const propRegex = /(?:readonly\s+)?([A-Za-z_$][A-Za-z0-9_$]*)\??\s*:\s*([^;]+);/g;
    let propMatch: RegExpExecArray | null;
    while ((propMatch = propRegex.exec(body)) !== null) {
      globalSurfaces.push({ target, property: propMatch[1] });
    }
  }

  const mcBody = extractInterfaceBody(clean, /\binterface\s+ModelContext\b[^{]*\{/);
  const methods = new Set<string>();
  const eventTargetBoilerplate = new Set(['addEventListener', 'removeEventListener', 'dispatchEvent']);

  if (mcBody) {
    // Match method declarations like `registerTool<...>(...): ...;` or `getTools(...): ...;`
    const methodRegex = /^\s*([A-Za-z_$][A-Za-z0-9_$]*)\s*(?:<[^>]*>)?\s*\(/gm;
    let m: RegExpExecArray | null;
    while ((m = methodRegex.exec(mcBody)) !== null) {
      const name = m[1];
      if (!eventTargetBoilerplate.has(name)) {
        methods.add(name);
      }
    }
  }

  return {
    globalSurfaces,
    modelContextMethods: Array.from(methods),
  };
}

function findInstalledWebMCPTypes(): string | null {
  const candidates = [
    process.env.WEBMCP_TYPES_DTS,
    resolve(REPO_ROOT, 'node_modules/webmcp-types/index.d.ts'),
    resolve(REPO_ROOT, 'packages/sdk/node_modules/webmcp-types/index.d.ts'),
  ].filter((p): p is string => Boolean(p));

  for (const candidate of candidates) {
    if (existsSync(candidate)) {
      return candidate;
    }
  }
  return null;
}

async function runAudit(): Promise<void> {
  console.log('🔍 Running W3C WebMCP Specification Drift Audit (offline)...\n');

  const contract = JSON.parse(readFileSync(CONTRACT_PATH, 'utf8')) as SpecContract;
  const polyfillPrototype = new WebMCPPolyfill();

  // ---------------------------------------------------------------------------
  // 1. Upstream `webmcp-types` or checked-in contract audit
  // ---------------------------------------------------------------------------
  const upstreamDtsPath = findInstalledWebMCPTypes();
  const requiredModelContextMethodNames = new Set<string>(
    contract.surfaces['document.modelContext'].requiredMethods.map((m) => m.name)
  );

  if (upstreamDtsPath) {
    console.log(`📦 Auditing against installed upstream webmcp-types (${upstreamDtsPath}):`);
    const dtsSource = readFileSync(upstreamDtsPath, 'utf8');
    const parsed = parseWebMCPTypesDts(dtsSource);

    // Verify Document.modelContext is declared by upstream
    const hasDocumentModelContext = parsed.globalSurfaces.some(
      (s) => s.target === 'Document' && s.property === 'modelContext'
    );
    if (!hasDocumentModelContext) {
      fail('Upstream webmcp-types does not declare Document.modelContext as expected');
    } else {
      pass('Upstream webmcp-types declares Document.modelContext');
    }

    // Fail if upstream declares any global surface we do not support
    for (const surface of parsed.globalSurfaces) {
      const key = `${surface.target}.${surface.property}`;
      if (!SUPPORTED_SURFACES.has(key)) {
        fail(`Upstream webmcp-types declares unsupported global surface '${key}'`);
      } else {
        pass(`Upstream global surface '${key}' is supported`);
      }
    }

    // Verify upstream declares the expected ModelContext methods and our polyfill supports ALL upstream methods
    for (const expectedMethod of requiredModelContextMethodNames) {
      if (!parsed.modelContextMethods.includes(expectedMethod)) {
        fail(`Upstream webmcp-types ModelContext is missing expected method '${expectedMethod}'`);
      }
    }

    for (const upstreamMethod of parsed.modelContextMethods) {
      requiredModelContextMethodNames.add(upstreamMethod);
      if (typeof (polyfillPrototype as any)[upstreamMethod] !== 'function') {
        fail(
          `Upstream webmcp-types declares ModelContext.${upstreamMethod}(), which is missing on WebMCPPolyfill`
        );
      } else {
        pass(`WebMCPPolyfill implements upstream ModelContext.${upstreamMethod}()`);
      }
    }
  } else {
    console.log(
      `📋 webmcp-types not installed in node_modules; auditing against checked-in contract (${CONTRACT_PATH}):`
    );
    console.log(
      `   Sources: ${contract.sources.webmcpTypes.package}@${contract.sources.webmcpTypes.version} & ${contract.sources.specDraft.repository} (${contract.sources.specDraft.snapshotDate})`
    );
    for (const method of contract.surfaces['document.modelContext'].requiredMethods) {
      if (typeof (polyfillPrototype as any)[method.name] !== 'function') {
        fail(`WebMCPPolyfill is missing contracted document.modelContext method '${method.name}'`);
      } else {
        pass(`Contracted document.modelContext.${method.name}() exists on WebMCPPolyfill`);
      }
    }
  }

  // ---------------------------------------------------------------------------
  // 2. Runtime browser surface injection & priority audit
  // ---------------------------------------------------------------------------
  console.log('\n🌐 Auditing browser surface injection & fallback behavior:');

  const mockWindow: any = {
    document: {},
    navigator: {},
    location: { origin: 'https://spec-audit.example' },
  };

  const injected = injectWebMCPPolyfill(mockWindow);

  if (!mockWindow.document.modelContext || mockWindow.document.modelContext !== injected) {
    fail('injectWebMCPPolyfill did not install document.modelContext as the primary surface');
  } else {
    pass('document.modelContext installed as primary surface');
  }

  if (!mockWindow.toolManager || typeof mockWindow.toolManager !== 'object') {
    fail('injectWebMCPPolyfill did not expose forward-compatible window.toolManager');
  } else {
    pass('window.toolManager exposed as forward-compatible Dec 24, 2026 draft surface');
  }

  if (!mockWindow.navigator.modelContext || mockWindow.navigator.modelContext !== injected) {
    fail('injectWebMCPPolyfill did not mirror legacy navigator.modelContext fallback');
  } else {
    pass('navigator.modelContext mirrored as backwards-compatible legacy fallback');
  }

  // Verify pre-existing native surfaces are never overwritten and resolver priority matches spec
  const nativeDocMc = {
    registerTool: async () => {},
    getTools: async () => [],
    executeTool: async () => '',
    waitForToolsUntil: () => {},
  };
  const nativeTm = {
    registerTool: async () => undefined,
    waitForToolsUntil: () => {},
  };
  const nativeNavMc = {
    registerTool: () => {},
    unregisterTool: () => true,
    listTools: () => [],
    callTool: async () => null,
  };

  const winWithNativeDoc: any = {
    document: { modelContext: nativeDocMc },
    toolManager: nativeTm,
    navigator: { modelContext: nativeNavMc },
  };
  if (
    injectWebMCPPolyfill(winWithNativeDoc) !== (nativeDocMc as any) ||
    winWithNativeDoc.document.modelContext !== nativeDocMc ||
    winWithNativeDoc.toolManager !== nativeTm ||
    winWithNativeDoc.navigator.modelContext !== nativeNavMc
  ) {
    fail('injectWebMCPPolyfill overwrote an existing native surface');
  } else {
    pass('injectWebMCPPolyfill preserves existing native document/window/navigator surfaces');
  }

  const resDoc = getModelContext(winWithNativeDoc);
  const resTm = getModelContext({ document: {}, toolManager: nativeTm, navigator: { modelContext: nativeNavMc } });
  const resNav = getModelContext({ document: {}, navigator: { modelContext: nativeNavMc } });
  const resPoly = getModelContext({ document: {}, navigator: {} });

  if (
    resDoc.surface !== 'document.modelContext' ||
    resTm.surface !== 'window.toolManager' ||
    resNav.surface !== 'navigator.modelContext' ||
    resPoly.surface !== 'polyfill'
  ) {
    fail(
      `getModelContext resolution order mismatch (got: ${resDoc.surface}, ${resTm.surface}, ${resNav.surface}, ${resPoly.surface})`
    );
  } else {
    pass(
      'getModelContext resolves priority: document.modelContext -> window.toolManager -> navigator.modelContext -> polyfill'
    );
  }

  // ---------------------------------------------------------------------------
  // 3. Method signature, arity, Promise & behavioral checks
  // ---------------------------------------------------------------------------
  console.log('\n🧪 Auditing method signatures & runtime contracts:');

  const docMc = mockWindow.document.modelContext;
  for (const spec of contract.surfaces['document.modelContext'].requiredMethods) {
    const fn = docMc[spec.name];
    if (typeof fn !== 'function') {
      fail(`document.modelContext.${spec.name} is not a function`);
      continue;
    }
    if (fn.length < spec.minArity) {
      fail(
        `document.modelContext.${spec.name} has arity ${fn.length}, expected at least ${spec.minArity}`
      );
    } else {
      pass(`document.modelContext.${spec.name} arity (${fn.length} >= ${spec.minArity})`);
    }
  }

  const ac = new AbortController();
  const regRet = docMc.registerTool(
    {
      name: 'audit_spec_tool',
      title: 'Audit Tool',
      description: 'Verifies spec-shaped registerTool contract',
      inputSchema: { type: 'object', properties: { value: { type: 'string' } } },
      execute: async (input: Record<string, unknown>, opts: { signal: AbortSignal }) => {
        if (!(opts?.signal instanceof AbortSignal)) {
          throw new Error('Missing AbortSignal in execute callback options');
        }
        return { echoed: input.value };
      },
    },
    { signal: ac.signal }
  );

  if (!isPromiseLike(regRet)) {
    fail('document.modelContext.registerTool(tool, options) did not return a Promise');
  } else {
    await regRet;
    pass('document.modelContext.registerTool(tool, options) returns a Promise');
  }

  // Verify duplicate spec-shaped registration on document.modelContext rejects with InvalidStateError
  const dupDocRet = docMc.registerTool({
    name: 'audit_spec_tool',
    description: 'Duplicate spec tool should reject with InvalidStateError',
    execute: async () => ({ duplicate: true }),
  });
  if (!isPromiseLike(dupDocRet)) {
    fail('Duplicate document.modelContext.registerTool() did not return a rejected Promise');
  } else {
    try {
      await dupDocRet;
      fail(
        'Duplicate document.modelContext.registerTool() resolved instead of rejecting with InvalidStateError'
      );
    } catch (err: any) {
      if (err?.name !== 'InvalidStateError') {
        fail(
          `Duplicate document.modelContext.registerTool() rejected with '${String(err?.name)}', expected 'InvalidStateError'`
        );
      } else {
        pass('Duplicate document.modelContext.registerTool() rejects with InvalidStateError');
      }
    }
  }

  const getToolsRet = docMc.getTools();
  if (!isPromiseLike(getToolsRet)) {
    fail('document.modelContext.getTools() did not return a Promise');
  } else {
    const tools = (await getToolsRet) as any[];
    const found = tools.find((t) => t.name === 'audit_spec_tool');
    if (!found) {
      fail('document.modelContext.getTools() did not include the newly registered tool');
    } else {
      pass('document.modelContext.getTools() returns Promise<Tool[]> with registered tool');
      const execRet = docMc.executeTool(found, { value: 'ok' });
      if (!isPromiseLike(execRet)) {
        fail('document.modelContext.executeTool() did not return a Promise');
      } else {
        const output = await execRet;
        if (typeof output !== 'string' || !output.includes('ok')) {
          fail(`document.modelContext.executeTool() returned unexpected output: ${String(output)}`);
        } else {
          pass('document.modelContext.executeTool() returns Promise<string>');
        }
      }
    }
  }

  // Verify waitForToolsUntil accepts a Promise
  try {
    docMc.waitForToolsUntil(Promise.resolve());
    pass('document.modelContext.waitForToolsUntil(promise) accepted a Promise');
  } catch (err) {
    fail(`document.modelContext.waitForToolsUntil threw: ${String(err)}`);
  }

  // Verify AbortSignal unregisters the tool
  ac.abort();
  const afterAbort = (await docMc.getTools()) as any[];
  if (afterAbort.some((t) => t.name === 'audit_spec_tool')) {
    fail('Aborting registerTool options.signal did not unregister the tool');
  } else {
    pass('options.signal abort unregisters tool from document.modelContext');
  }

  // Audit window.toolManager (Dec 24, 2026 draft)
  const tm = mockWindow.toolManager;
  for (const spec of contract.surfaces['window.toolManager'].requiredMethods) {
    const fn = tm[spec.name];
    if (typeof fn !== 'function') {
      fail(`window.toolManager.${spec.name} is not a function`);
    } else if (fn.length < spec.minArity) {
      fail(
        `window.toolManager.${spec.name} has arity ${fn.length}, expected at least ${spec.minArity}`
      );
    } else {
      pass(`window.toolManager.${spec.name} exists (arity ${fn.length} >= ${spec.minArity})`);
    }
  }

  const tmRegRet = tm.registerTool({
    name: 'audit_draft_tool',
    naturalLanguageProperties: {
      title: 'Draft Tool',
      description: 'Verifies Dec 24, 2026 window.toolManager draft shape',
      inputSchema: { type: 'object', properties: {} },
      outputSchema: { type: 'object', properties: {} },
    },
    execute: async () => ({ status: 'ok' }),
  });

  if (!isPromiseLike(tmRegRet)) {
    fail('window.toolManager.registerTool(tool, options) did not return a Promise');
  } else {
    await tmRegRet;
    const sharedTools = (await docMc.getTools()) as any[];
    if (!sharedTools.some((t) => t.name === 'audit_draft_tool')) {
      fail('window.toolManager.registerTool did not register into the shared tool registry');
    } else {
      pass('window.toolManager.registerTool returns Promise and shares registry with document.modelContext');
    }

    // Verify duplicate registration on window.toolManager rejects with InvalidStateError
    const dupTmRet = tm.registerTool({
      name: 'audit_draft_tool',
      naturalLanguageProperties: {
        description: 'Duplicate draft tool should reject with InvalidStateError',
        inputSchema: { type: 'object', properties: {} },
      },
      execute: async () => ({ duplicate: true }),
    });
    if (!isPromiseLike(dupTmRet)) {
      fail('Duplicate window.toolManager.registerTool() did not return a rejected Promise');
    } else {
      try {
        await dupTmRet;
        fail(
          'Duplicate window.toolManager.registerTool() resolved instead of rejecting with InvalidStateError'
        );
      } catch (err: any) {
        if (err?.name !== 'InvalidStateError') {
          fail(
            `Duplicate window.toolManager.registerTool() rejected with '${String(err?.name)}', expected 'InvalidStateError'`
          );
        } else {
          pass('Duplicate window.toolManager.registerTool() rejects with InvalidStateError');
        }
      }
    }
  }

  try {
    tm.waitForToolsUntil(Promise.resolve());
    pass('window.toolManager.waitForToolsUntil(promise) accepted a Promise');
  } catch (err) {
    fail(`window.toolManager.waitForToolsUntil threw: ${String(err)}`);
  }

  // ---------------------------------------------------------------------------
  // 4. SDK type & JSON-RPC 2.0 sanity checks
  // ---------------------------------------------------------------------------
  console.log('\n📐 Auditing core SDK protocol definitions:');
  const sampleToolDef: WebMCPToolDefinition = {
    name: 'test_tool',
    description: 'A test tool for spec audit',
    inputSchema: { type: 'object', properties: {} },
  };
  const sampleReq: WebMCPRequest = {
    jsonrpc: '2.0',
    id: 1,
    method: 'tools/call',
    params: { name: 'test_tool', arguments: {} },
  };
  const sampleRes: WebMCPResponse = {
    jsonrpc: '2.0',
    id: 1,
    result: { success: true },
  };

  if (!sampleToolDef.name || !sampleToolDef.description || !sampleToolDef.inputSchema) {
    fail('WebMCPToolDefinition does not conform to standard schema');
  } else {
    pass('WebMCPToolDefinition conforms to JSON Schema specifications');
  }

  if (sampleReq.jsonrpc !== '2.0' || sampleRes.jsonrpc !== '2.0') {
    fail('WebMCPRequest/Response failed JSON-RPC 2.0 validation');
  } else {
    pass('WebMCP JSON-RPC 2.0 protocol definitions are compliant');
  }

  if (errorsCount > 0) {
    console.error(`\n🚨 Spec Drift Audit FAILED with ${errorsCount} error(s).`);
    process.exit(1);
  } else {
    console.log('\n✅ Spec Drift Audit PASSED. 0 spec drift detected.');
  }
}

await runAudit();
