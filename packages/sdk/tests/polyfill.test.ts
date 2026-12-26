import { describe, expect, test } from 'bun:test';
import {
  getModelContext,
  injectWebMCPPolyfill,
  WebMCPPolyfill,
  type SpecModelContext,
  type ToolManagerLike,
} from '../src/frontend/polyfill';

describe('W3C WebMCP Browser Polyfill (document.modelContext, window.toolManager, navigator.modelContext)', () => {
  test('legacy API: should register, list, call, and unregister tools on WebMCPPolyfill instance', async () => {
    const polyfill = new WebMCPPolyfill();

    polyfill.registerTool(
      {
        name: 'test_calculator',
        description: 'Add two numbers',
        inputSchema: {
          type: 'object',
          properties: {
            a: { type: 'number' },
            b: { type: 'number' },
          },
          required: ['a', 'b'],
        },
      },
      async (args: any) => args.a + args.b
    );

    const tools = polyfill.listTools();
    expect(tools.length).toBe(1);
    expect(tools[0].name).toBe('test_calculator');

    const result = await polyfill.callTool('test_calculator', { a: 15, b: 27 });
    expect(result).toBe(42);

    const unregistered = polyfill.unregisterTool('test_calculator');
    expect(unregistered).toBe(true);
    expect(polyfill.listTools().length).toBe(0);
  });

  test('legacy API: should throw error when calling unregistered tool or registering invalid tool', async () => {
    const polyfill = new WebMCPPolyfill();

    expect(() => polyfill.registerTool({} as any, async () => {})).toThrow();
    await expect(polyfill.callTool('non_existent')).rejects.toThrow();
  });

  test('legacy API: should safely inject navigator.modelContext on window without document', () => {
    const mockWindow: any = {
      navigator: {},
    };

    const polyfill = injectWebMCPPolyfill(mockWindow);
    expect(mockWindow.navigator.modelContext).toBeDefined();
    expect(mockWindow.navigator.modelContext).toBe(polyfill);
  });

  test('should install document.modelContext as primary, expose window.toolManager, and mirror navigator.modelContext', () => {
    const mockWindow: any = {
      document: {},
      navigator: {},
      location: { origin: 'https://example.test' },
    };

    const polyfill = injectWebMCPPolyfill(mockWindow);

    expect(mockWindow.document.modelContext).toBe(polyfill);
    expect(mockWindow.navigator.modelContext).toBe(polyfill);
    expect(mockWindow.toolManager).toBeDefined();
    expect(typeof mockWindow.toolManager.registerTool).toBe('function');
    expect(typeof mockWindow.toolManager.waitForToolsUntil).toBe('function');
  });

  test('spec API: registerTool with execute returns Promise, supports getTools, executeTool, waitForToolsUntil, and AbortSignal unregister', async () => {
    const mockWindow: any = {
      document: {},
      navigator: {},
      location: { origin: 'https://app.example' },
    };

    const mc = injectWebMCPPolyfill(mockWindow);
    const abortController = new AbortController();

    let toolChangeCount = 0;
    let activatedName = '';
    mc.addEventListener('toolchange', () => {
      toolChangeCount++;
    });
    mc.addEventListener('toolactivated', (ev: Event) => {
      activatedName = (ev as any).toolName;
    });

    const regPromise = mc.registerTool(
      {
        name: 'get_weather',
        title: 'Get Weather',
        description: 'Returns weather data for a city',
        inputSchema: {
          type: 'object',
          properties: { city: { type: 'string' } },
          required: ['city'],
        },
        outputSchema: {
          type: 'object',
          properties: { temp: { type: 'number' } },
        },
        annotations: { readOnlyHint: true },
        execute: async (input, { signal }) => {
          expect(signal).toBeInstanceOf(AbortSignal);
          return { city: (input as any).city, temp: 72 };
        },
      },
      { signal: abortController.signal }
    );

    expect(regPromise).toBeInstanceOf(Promise);
    await regPromise;
    expect(toolChangeCount).toBe(1);

    // Verify waitForToolsUntil delays getTools until readiness promise resolves
    let readyResolved = false;
    let resolveReady!: () => void;
    const readyPromise = new Promise<void>((resolve) => {
      resolveReady = () => {
        readyResolved = true;
        resolve();
      };
    });
    mc.waitForToolsUntil(readyPromise);

    const toolsPromise = mc.getTools();
    expect(readyResolved).toBe(false);
    resolveReady();
    const tools = await toolsPromise;
    expect(readyResolved).toBe(true);

    expect(tools.length).toBe(1);
    expect(tools[0].name).toBe('get_weather');
    expect(tools[0].title).toBe('Get Weather');
    expect(tools[0].description).toBe('Returns weather data for a city');
    expect(tools[0].origin).toBe('https://app.example');
    expect(tools[0].annotations?.readOnlyHint).toBe(true);

    const output = await mc.executeTool(tools[0], { city: 'Seattle' });
    expect(activatedName).toBe('get_weather');
    expect(JSON.parse(output)).toEqual({ city: 'Seattle', temp: 72 });

    // Abort signal should unregister the tool
    abortController.abort();
    expect(toolChangeCount).toBe(2);
    expect((await mc.getTools()).length).toBe(0);

    // Executing stale Tool snapshot after unregistration should reject
    await expect(mc.executeTool(tools[0], { city: 'Seattle' })).rejects.toThrow();
  });

  test('spec API: pre-aborted signal prevents tool registration and aborting old signal does not remove re-registered tool', async () => {
    const mc = new WebMCPPolyfill();

    const preAborted = new AbortController();
    preAborted.abort();
    await mc.registerTool(
      {
        name: 'skipped_tool',
        description: 'Should not be registered',
        execute: () => 'never',
      },
      { signal: preAborted.signal }
    );
    expect((await mc.getTools()).length).toBe(0);

    const firstController = new AbortController();
    await mc.registerTool(
      {
        name: 'replaceable_tool',
        description: 'v1',
        execute: () => 'v1',
      },
      { signal: firstController.signal }
    );

    // Unregister v1 and register v2 with the same name
    expect(mc.unregisterTool('replaceable_tool')).toBe(true);
    await mc.registerTool({
      name: 'replaceable_tool',
      description: 'v2',
      execute: () => 'v2',
    });

    // Aborting v1 signal must NOT remove v2
    firstController.abort();
    const tools = await mc.getTools();
    expect(tools.length).toBe(1);
    expect(tools[0].description).toBe('v2');
    expect(await mc.executeTool(tools[0], {})).toBe('v2');

    // Also verify aborting a spec registration's signal does not remove a later legacy overwrite
    const secondController = new AbortController();
    await mc.registerTool(
      {
        name: 'legacy_overwritten_tool',
        description: 'spec v1',
        execute: () => 'spec v1',
      },
      { signal: secondController.signal }
    );

    await mc.registerTool(
      {
        name: 'legacy_overwritten_tool',
        description: 'legacy v2',
        inputSchema: { type: 'object', properties: {} },
      },
      async () => 'legacy v2'
    );

    secondController.abort();
    const afterAbortTools = await mc.getTools();
    const overwritten = afterAbortTools.find((t) => t.name === 'legacy_overwritten_tool');
    expect(overwritten).toBeDefined();
    expect(overwritten?.description).toBe('legacy v2');
    expect(await mc.callTool('legacy_overwritten_tool')).toBe('legacy v2');
  });

  test('spec API: duplicate tool names reject with InvalidStateError on document.modelContext and window.toolManager', async () => {
    const mockWindow: any = {
      document: {},
      navigator: {},
      location: { origin: 'https://dup.example' },
    };

    const mc = injectWebMCPPolyfill(mockWindow);
    const tm: ToolManagerLike = mockWindow.toolManager;
    const ac = new AbortController();

    let toolChangeCount = 0;
    mc.addEventListener('toolchange', () => {
      toolChangeCount++;
    });

    await mc.registerTool(
      {
        name: 'unique_tool',
        description: 'original',
        execute: () => 'original',
      },
      { signal: ac.signal }
    );
    expect(toolChangeCount).toBe(1);

    // Duplicate on document.modelContext rejects with InvalidStateError DOMException
    let docDupErr: unknown;
    try {
      await mc.registerTool({
        name: 'unique_tool',
        description: 'duplicate via document.modelContext',
        execute: () => 'dup-doc',
      });
    } catch (err) {
      docDupErr = err;
    }
    expect(docDupErr).toBeInstanceOf(DOMException);
    expect((docDupErr as DOMException).name).toBe('InvalidStateError');

    // Duplicate on window.toolManager rejects with InvalidStateError DOMException
    let tmDupErr: unknown;
    try {
      await tm.registerTool({
        name: 'unique_tool',
        naturalLanguageProperties: {
          description: 'duplicate via window.toolManager',
          inputSchema: { type: 'object', properties: {} },
        },
        execute: () => 'dup-tm',
      });
    } catch (err) {
      tmDupErr = err;
    }
    expect(tmDupErr).toBeInstanceOf(DOMException);
    expect((tmDupErr as DOMException).name).toBe('InvalidStateError');

    // Original registration remains intact and no extra toolchange events fired
    expect(toolChangeCount).toBe(1);
    const tools = await mc.getTools();
    expect(tools.length).toBe(1);
    expect(tools[0].description).toBe('original');
    expect(await mc.executeTool(tools[0], {})).toBe('original');

    // Duplicate directly on window.toolManager after registering via window.toolManager
    await tm.registerTool({
      name: 'tm_only_tool',
      naturalLanguageProperties: {
        description: 'first draft tool',
        inputSchema: { type: 'object', properties: {} },
      },
      execute: () => 'first',
    });

    let tmSameSurfaceErr: unknown;
    try {
      await tm.registerTool({
        name: 'tm_only_tool',
        naturalLanguageProperties: {
          description: 'second draft tool',
          inputSchema: { type: 'object', properties: {} },
        },
        execute: () => 'second',
      });
    } catch (err) {
      tmSameSurfaceErr = err;
    }
    expect(tmSameSurfaceErr).toBeInstanceOf(DOMException);
    expect((tmSameSurfaceErr as DOMException).name).toBe('InvalidStateError');

    // Fallback to Error with name 'InvalidStateError' when DOMException is unavailable
    const originalDOMException = globalThis.DOMException;
    try {
      (globalThis as any).DOMException = undefined;
      let fallbackErr: unknown;
      try {
        await mc.registerTool({
          name: 'unique_tool',
          description: 'duplicate without DOMException',
          execute: () => 'fallback',
        });
      } catch (err) {
        fallbackErr = err;
      }
      expect(fallbackErr).toBeInstanceOf(Error);
      expect((fallbackErr as Error).name).toBe('InvalidStateError');
    } finally {
      (globalThis as any).DOMException = originalDOMException;
    }

    // After aborting original signal, re-registering the same name succeeds
    ac.abort();
    await mc.registerTool({
      name: 'unique_tool',
      description: 're-registered after abort',
      execute: () => 're-registered',
    });
    const finalTools = await mc.getTools();
    const reRegistered = finalTools.find((t) => t.name === 'unique_tool');
    expect(reRegistered?.description).toBe('re-registered after abort');
    expect(await mc.executeTool(reRegistered!, {})).toBe('re-registered');
  });

  test('legacy API: two-argument registerTool still overwrites existing tool by name', async () => {
    const mc = new WebMCPPolyfill();

    await mc.registerTool(
      {
        name: 'legacy_tool',
        description: 'version 1',
        inputSchema: { type: 'object', properties: {} },
      },
      async () => 'v1'
    );

    await mc.registerTool(
      {
        name: 'legacy_tool',
        description: 'version 2',
        inputSchema: { type: 'object', properties: {} },
      },
      async () => 'v2'
    );

    const tools = mc.listTools();
    expect(tools.length).toBe(1);
    expect(tools[0].description).toBe('version 2');
    expect(await mc.callTool('legacy_tool')).toBe('v2');
  });

  test('window.toolManager (Dec 24, 2026 draft): registers draft ToolManagerTool into shared registry', async () => {
    const mockWindow: any = {
      document: {},
      navigator: {},
      location: { origin: 'https://draft.example' },
    };

    const mc = injectWebMCPPolyfill(mockWindow);
    const tm: ToolManagerLike = mockWindow.toolManager;
    const ac = new AbortController();

    const regResult = tm.registerTool(
      {
        name: 'draft_search',
        naturalLanguageProperties: {
          title: 'Draft Search',
          description: 'Search via window.toolManager draft API',
          inputSchema: {
            type: 'object',
            properties: { q: { type: 'string' } },
            required: ['q'],
          },
          outputSchema: {
            type: 'object',
            properties: { hits: { type: 'number' } },
          },
          annotations: {
            effectHint: 'none',
            audienceHint: 'user',
          },
        },
        execute: async (input) => ({ hits: String((input as any).q).length }),
      },
      { signal: ac.signal }
    );

    expect(regResult).toBeInstanceOf(Promise);
    expect(await regResult).toBeUndefined();

    // Shared registry: visible via document.modelContext.getTools() and legacy listTools()
    const specTools = await mc.getTools();
    expect(specTools.length).toBe(1);
    expect(specTools[0].name).toBe('draft_search');
    expect(specTools[0].title).toBe('Draft Search');
    expect(specTools[0].description).toBe('Search via window.toolManager draft API');
    expect(specTools[0].annotations?.readOnlyHint).toBe(true);

    expect(mc.listTools().map((t) => t.name)).toEqual(['draft_search']);

    const executed = await mc.executeTool(specTools[0], { q: 'webmcp' });
    expect(JSON.parse(executed)).toEqual({ hits: 6 });

    // waitForToolsUntil on window.toolManager shares readiness queue with document.modelContext
    let done = false;
    tm.waitForToolsUntil(
      new Promise<void>((resolve) => {
        setTimeout(() => {
          done = true;
          resolve();
        }, 10);
      })
    );
    await mc.getTools();
    expect(done).toBe(true);

    // Abort unregisters from shared registry
    ac.abort();
    expect((await mc.getTools()).length).toBe(0);
  });

  test('legacy fallback: reuses pre-existing navigator.modelContext when document.modelContext is missing', () => {
    const existingLegacyContext = {
      registerTool: () => {},
      unregisterTool: () => true,
      listTools: () => [],
      callTool: async () => ({ ok: true }),
    };

    const mockWindow: any = {
      document: {},
      navigator: {
        modelContext: existingLegacyContext,
      },
    };

    const resolvedBefore = getModelContext(mockWindow);
    expect(resolvedBefore.surface).toBe('navigator.modelContext');
    expect(resolvedBefore.context).toBe(existingLegacyContext);

    const active = injectWebMCPPolyfill(mockWindow);
    expect(active).toBe(existingLegacyContext as any);
    expect(mockWindow.navigator.modelContext).toBe(existingLegacyContext);
    expect(mockWindow.document.modelContext).toBe(existingLegacyContext);

    // Resolver still recognizes the underlying native surface as navigator.modelContext
    const resolvedAfter = getModelContext(mockWindow);
    expect(resolvedAfter.surface).toBe('navigator.modelContext');
    expect(resolvedAfter.context).toBe(existingLegacyContext);
  });

  test('never overwrites native document.modelContext, window.toolManager, or navigator.modelContext', async () => {
    const nativeDocContext = {
      registerTool: async () => {},
      waitForToolsUntil: () => {},
      getTools: async () => [],
      executeTool: async () => 'native-doc',
    } as unknown as SpecModelContext;

    const nativeToolManagerCalls: string[] = [];
    const nativeToolManager: ToolManagerLike = {
      registerTool: async (tool) => {
        nativeToolManagerCalls.push(tool.name);
        return undefined;
      },
      waitForToolsUntil: () => {},
    };

    const nativeNavContext = {
      registerTool: () => {},
      unregisterTool: () => false,
      listTools: () => [],
      callTool: async () => 'native-nav',
    };

    // Case 1: all three native surfaces exist
    const winAll: any = {
      document: { modelContext: nativeDocContext },
      toolManager: nativeToolManager,
      navigator: { modelContext: nativeNavContext },
    };

    const activeAll = injectWebMCPPolyfill(winAll);
    expect(activeAll).toBe(nativeDocContext as any);
    expect(winAll.document.modelContext).toBe(nativeDocContext);
    expect(winAll.toolManager).toBe(nativeToolManager);
    expect(winAll.navigator.modelContext).toBe(nativeNavContext);

    const resolvedAll = getModelContext(winAll);
    expect(resolvedAll.surface).toBe('document.modelContext');
    expect(resolvedAll.context).toBe(nativeDocContext);

    // Case 2: only native window.toolManager exists
    const winToolManagerOnly: any = {
      document: {},
      toolManager: nativeToolManager,
      navigator: {},
    };

    const resolvedTm = getModelContext(winToolManagerOnly);
    expect(resolvedTm.surface).toBe('window.toolManager');
    expect(resolvedTm.context).toBe(nativeToolManager);

    const polyfillWithNativeTm = injectWebMCPPolyfill(winToolManagerOnly);
    expect(winToolManagerOnly.toolManager).toBe(nativeToolManager);
    await polyfillWithNativeTm.registerTool({
      name: 'bridged_tool',
      description: 'Forwarded to native toolManager',
      execute: () => 'ok',
    });
    expect(nativeToolManagerCalls).toEqual(['bridged_tool']);
  });

  test('getModelContext returns polyfill surface when no native surfaces are present', () => {
    const mockWindow: any = {
      document: {},
      navigator: {},
    };

    const first = getModelContext(mockWindow);
    expect(first.surface).toBe('polyfill');
    expect(first.context).toBeInstanceOf(WebMCPPolyfill);
    expect(mockWindow.document.modelContext).toBe(first.context);

    // Repeated call returns the same polyfill instance with surface 'polyfill'
    const second = getModelContext(mockWindow);
    expect(second.surface).toBe('polyfill');
    expect(second.context).toBe(first.context);
  });
});
