import type { WebMCPToolDefinition, WebMCPToolHandler } from '../types/index';

/**
 * Value that may be returned synchronously or via Promise.
 */
export type MaybePromise<T> = T | Promise<T>;

/**
 * Options passed to a tool's `execute` callback (per `webmcp-types@0.2.1` and the W3C WebMCP draft).
 */
export interface SpecToolExecuteCallbackOptions {
  signal: AbortSignal;
}

/**
 * Spec-shaped tool execution callback.
 */
export type SpecToolExecuteCallback<
  TInput extends object = Record<string, unknown>,
  TOutput = unknown,
> = (inputObject: TInput, options: SpecToolExecuteCallbackOptions) => MaybePromise<TOutput>;

/**
 * Metadata annotations on a `document.modelContext` tool (`webmcp-types@0.2.1`).
 */
export interface SpecToolAnnotations {
  readOnlyHint?: boolean;
  untrustedContentHint?: boolean;
  consequentialHint?: boolean;
  debugging?: boolean;
}

/**
 * Metadata annotations in the Dec 24, 2026 `window.toolManager` specification draft.
 */
export type DraftToolEffect = 'unknown' | 'none' | 'modifies' | 'consequential';
export type DraftToolOutputTrust = 'unknown' | 'trusted' | 'untrusted';
export type DraftToolAudience = 'unknown' | 'user' | 'developer';

export interface DraftToolAnnotations {
  effectHint?: DraftToolEffect;
  outputTrustHint?: DraftToolOutputTrust;
  audienceHint?: DraftToolAudience;
}

/**
 * Spec-shaped tool descriptor for `document.modelContext.registerTool` (`webmcp-types@0.2.1`).
 */
export interface SpecModelContextTool<
  TInput extends object = Record<string, unknown>,
  TOutput = unknown,
> {
  name: string;
  title?: string;
  description: string;
  inputSchema?: object;
  outputSchema?: object;
  execute: SpecToolExecuteCallback<TInput, TOutput>;
  annotations?: SpecToolAnnotations;
}

/**
 * Options for `document.modelContext.registerTool` (`webmcp-types@0.2.1`).
 */
export interface SpecModelContextRegisterToolOptions {
  signal?: AbortSignal;
  exposedTo?: string[];
}

/**
 * Options for `document.modelContext.getTools` (`webmcp-types@0.2.1`).
 */
export interface SpecModelContextGetToolOptions {
  fromOrigins?: string[];
}

/**
 * Options for `document.modelContext.executeTool` (`webmcp-types@0.2.1`).
 */
export interface SpecModelContextExecuteToolOptions {
  signal?: AbortSignal;
}

/**
 * Snapshot of a registered tool returned by `document.modelContext.getTools()` (`webmcp-types@0.2.1`).
 */
export interface SpecTool {
  readonly name: string;
  readonly title: string;
  readonly description: string;
  readonly inputSchema: object | null;
  readonly outputSchema: object | null;
  readonly source: WindowProxy | null;
  readonly origin: string;
  readonly annotations: SpecToolAnnotations | null;
}

/**
 * Event dispatched when a tool begins execution or is cancelled.
 */
export interface SpecToolEvent extends Event {
  readonly toolName: string;
}

/**
 * Spec-aligned `document.modelContext` interface matching `webmcp-types@0.2.1`.
 */
export interface SpecModelContext extends EventTarget {
  registerTool(
    tool: SpecModelContextTool<any, any>,
    options?: SpecModelContextRegisterToolOptions
  ): Promise<void>;
  waitForToolsUntil(promise: Promise<any>): void;
  getTools(options?: SpecModelContextGetToolOptions): Promise<SpecTool[]>;
  executeTool(
    tool: SpecTool,
    inputObject?: object,
    options?: SpecModelContextExecuteToolOptions
  ): Promise<string>;
  ontoolchange: ((this: SpecModelContext, ev: Event) => any) | null;
  ontoolactivated: ((this: SpecModelContext, ev: SpecToolEvent) => any) | null;
  ontoolcancel: ((this: SpecModelContext, ev: SpecToolEvent) => any) | null;
}

/**
 * Natural-language metadata for a `window.toolManager` tool (Dec 24, 2026 spec draft).
 */
export interface ToolManagerNaturalLanguageProperties {
  title?: string;
  description: string;
  inputSchema: object;
  outputSchema?: object;
  annotations?: DraftToolAnnotations | SpecToolAnnotations;
}

/**
 * Tool descriptor for `window.toolManager.registerTool` (Dec 24, 2026 spec draft, experimental).
 */
export interface ToolManagerTool<
  TInput extends object = Record<string, unknown>,
  TOutput = unknown,
> {
  name: string;
  naturalLanguageProperties?: ToolManagerNaturalLanguageProperties;
  execute: SpecToolExecuteCallback<TInput, TOutput>;
}

/**
 * Options for `window.toolManager.registerTool` (Dec 24, 2026 spec draft, experimental).
 */
export interface ToolManagerRegisterToolOptions {
  exposedToOrigins?: string[];
  composedUnderAncestorOrigins?: string[];
  signal?: AbortSignal;
}

/**
 * Forward-compatible / experimental interface for the Dec 24, 2026 `window.toolManager` spec draft.
 */
export interface ToolManagerLike {
  registerTool(
    tool: ToolManagerTool<any, any>,
    options?: ToolManagerRegisterToolOptions
  ): Promise<undefined | void>;
  waitForToolsUntil(promise: Promise<any>): void;
}

/**
 * Backwards-compatible legacy ModelContext interface (used by earlier `@thestudioxi/webmcp` versions
 * and pre-Chrome 152 `navigator.modelContext` code).
 */
export interface ModelContext {
  registerTool(
    tool: SpecModelContextTool<any, any>,
    options?: SpecModelContextRegisterToolOptions
  ): Promise<void> | void;
  registerTool(tool: WebMCPToolDefinition, handler: WebMCPToolHandler): Promise<void> | void;
  unregisterTool(name: string): boolean;
  listTools(): WebMCPToolDefinition[];
  callTool(name: string, params?: Record<string, any>): Promise<any>;
  waitForToolsUntil?(promise: Promise<any>): void;
  getTools?(options?: SpecModelContextGetToolOptions): Promise<SpecTool[]>;
  executeTool?(
    tool: SpecTool,
    inputObject?: object,
    options?: SpecModelContextExecuteToolOptions
  ): Promise<string>;
}

/**
 * Identifies which browser WebMCP surface was resolved.
 */
export type ModelContextSurface =
  | 'document.modelContext'
  | 'window.toolManager'
  | 'navigator.modelContext'
  | 'polyfill';

/**
 * Result returned by `getModelContext()`.
 */
export interface ResolvedModelContext {
  context: SpecModelContext | ToolManagerLike | ModelContext | WebMCPPolyfill;
  surface: ModelContextSurface;
}

/**
 * Typed view of a browser Document that may expose `document.modelContext`
 * without colliding with `webmcp-types`'s own global `Document` declaration.
 */
export type WebMCPDocument = Omit<Document, 'modelContext'> & {
  readonly modelContext?: SpecModelContext | ModelContext;
};

/**
 * Typed view of a browser Window that may expose `toolManager`, `document.modelContext`,
 * and legacy `navigator.modelContext`.
 */
export interface WebMCPWindow extends Window {
  readonly toolManager?: ToolManagerLike;
}

/**
 * Guarded global augmentations for surfaces NOT declared by `webmcp-types@0.2.1`.
 * (`Document.modelContext` is intentionally NOT re-declared globally here so that installing
 * `webmcp-types` alongside `@thestudioxi/webmcp` never triggers TS2717 property type conflicts.
 * Use `getModelContext()` or `WebMCPDocument` for strongly typed access without `webmcp-types`.)
 */
declare global {
  interface Window {
    /**
     * Forward-compatible / experimental Dec 24, 2026 W3C WebMCP draft surface.
     */
    readonly toolManager?: ToolManagerLike;
  }

  interface Navigator {
    /**
     * Legacy WebMCP surface (deprecated in Chrome 150, removed in Chrome 152).
     * Prefer `document.modelContext` or `getModelContext()`.
     */
    readonly modelContext?: ModelContext | SpecModelContext;
  }
}

interface InternalToolEntry {
  registrationId: symbol;
  name: string;
  title: string;
  description: string;
  inputSchema: Record<string, any> | null;
  outputSchema: Record<string, any> | null;
  annotations: SpecToolAnnotations | null;
  exposedTo?: string[];
  execute: SpecToolExecuteCallback<any, any>;
}

export interface WebMCPPolyfillOptions {
  source?: WindowProxy | null;
  origin?: string;
  nativeToolManager?: ToolManagerLike;
}

const POLYFILL_MARKER = Symbol('thestudioxi.webmcp.polyfill');
const mirroredSurfaceMap = new WeakMap<object, ModelContextSurface>();

function cloneSchema<T>(value: T | null | undefined): T | null {
  if (value == null) return null;
  try {
    return structuredClone(value);
  } catch {
    return JSON.parse(JSON.stringify(value));
  }
}

function createToolEvent(type: 'toolactivated' | 'toolcancel', toolName: string): SpecToolEvent {
  const ev = new Event(type) as SpecToolEvent & { toolName: string };
  Object.defineProperty(ev, 'toolName', {
    value: toolName,
    writable: false,
    enumerable: true,
    configurable: true,
  });
  return ev;
}

function createAbortError(message = 'Tool execution was aborted'): Error {
  if (typeof DOMException !== 'undefined') {
    return new DOMException(message, 'AbortError');
  }
  const err = new Error(message);
  err.name = 'AbortError';
  return err;
}

function createInvalidStateError(message: string): Error {
  if (typeof DOMException !== 'undefined') {
    return new DOMException(message, 'InvalidStateError');
  }
  const err = new Error(message);
  err.name = 'InvalidStateError';
  return err;
}

function isSpecToolDescriptor(value: unknown): value is SpecModelContextTool<any, any> {
  return (
    typeof value === 'object' &&
    value !== null &&
    typeof (value as SpecModelContextTool).execute === 'function'
  );
}

function normalizeAnnotations(
  annotations?: SpecToolAnnotations | DraftToolAnnotations | null
): SpecToolAnnotations | null {
  if (!annotations) return null;
  const result: SpecToolAnnotations = {};
  const spec = annotations as SpecToolAnnotations;
  const draft = annotations as DraftToolAnnotations;

  if (typeof spec.readOnlyHint === 'boolean') {
    result.readOnlyHint = spec.readOnlyHint;
  } else if (draft.effectHint === 'none') {
    result.readOnlyHint = true;
  }

  if (typeof spec.consequentialHint === 'boolean') {
    result.consequentialHint = spec.consequentialHint;
  } else if (draft.effectHint === 'consequential') {
    result.consequentialHint = true;
  }

  if (typeof spec.untrustedContentHint === 'boolean') {
    result.untrustedContentHint = spec.untrustedContentHint;
  } else if (draft.outputTrustHint === 'untrusted') {
    result.untrustedContentHint = true;
  }

  if (typeof spec.debugging === 'boolean') {
    result.debugging = spec.debugging;
  } else if (draft.audienceHint === 'developer') {
    result.debugging = true;
  }

  return Object.keys(result).length > 0 ? result : cloneSchema(spec);
}

function isPolyfillObject(obj: unknown): boolean {
  return Boolean(obj && typeof obj === 'object' && (obj as any)[POLYFILL_MARKER] === true);
}

function defineReadonlyProperty(target: any, property: string, value: unknown): boolean {
  if (!target || typeof target !== 'object') return false;
  try {
    Object.defineProperty(target, property, {
      value,
      writable: false,
      configurable: true,
      enumerable: true,
    });
    return true;
  } catch {
    return false;
  }
}

/**
 * WebMCP browser polyfill implementing the current `document.modelContext` surface
 * (`webmcp-types@0.2.1`), forward-compatible `window.toolManager` support (Dec 24, 2026 draft),
 * and backwards-compatible legacy `navigator.modelContext` methods.
 */
export class WebMCPPolyfill extends EventTarget implements SpecModelContext, ModelContext {
  readonly [POLYFILL_MARKER] = true;

  private tools = new Map<string, InternalToolEntry>();
  private toolSnapshots = new WeakMap<SpecTool, symbol>();
  private pendingReadyPromises = new Set<Promise<unknown>>();
  private sourceWindow: WindowProxy | null;
  private origin: string;
  private nativeToolManager?: ToolManagerLike;

  ontoolchange: ((this: SpecModelContext, ev: Event) => any) | null = null;
  ontoolactivated: ((this: SpecModelContext, ev: SpecToolEvent) => any) | null = null;
  ontoolcancel: ((this: SpecModelContext, ev: SpecToolEvent) => any) | null = null;

  constructor(options: WebMCPPolyfillOptions = {}) {
    super();
    this.sourceWindow = options.source ?? null;
    this.origin = options.origin ?? '';
    this.nativeToolManager = options.nativeToolManager;
  }

  /**
   * Registers a tool using either:
   * - Spec shape (`document.modelContext`): `registerTool(toolWithExecute, options?)`
   * - Legacy shape: `registerTool(definition, handler)`
   */
  registerTool(
    tool: SpecModelContextTool<any, any>,
    options?: SpecModelContextRegisterToolOptions
  ): Promise<void>;
  registerTool(definition: WebMCPToolDefinition, handler: WebMCPToolHandler): Promise<void>;
  registerTool(
    toolOrDefinition: SpecModelContextTool<any, any> | WebMCPToolDefinition,
    optionsOrHandler?: SpecModelContextRegisterToolOptions | WebMCPToolHandler
  ): Promise<void> {
    if (!toolOrDefinition || typeof toolOrDefinition !== 'object' || !toolOrDefinition.name) {
      throw new Error('[WebMCPPolyfill] Invalid tool definition: missing name');
    }

    let entry: InternalToolEntry;
    let registerOptions: SpecModelContextRegisterToolOptions | undefined;

    if (typeof optionsOrHandler === 'function') {
      const definition = toolOrDefinition as WebMCPToolDefinition;
      const handler = optionsOrHandler;
      entry = {
        registrationId: Symbol(definition.name),
        name: definition.name,
        title: (definition as any).title ?? '',
        description: definition.description ?? '',
        inputSchema: definition.inputSchema ? cloneSchema(definition.inputSchema) : null,
        outputSchema: null,
        annotations: null,
        execute: (input) => handler((input ?? {}) as Record<string, any>),
      };
    } else if (isSpecToolDescriptor(toolOrDefinition)) {
      const specTool = toolOrDefinition;
      registerOptions = optionsOrHandler;
      if (this.tools.has(specTool.name)) {
        return Promise.reject(
          createInvalidStateError(
            `[WebMCPPolyfill] A tool named "${specTool.name}" is already registered`
          )
        );
      }
      entry = {
        registrationId: Symbol(specTool.name),
        name: specTool.name,
        title: specTool.title ?? '',
        description: specTool.description ?? '',
        inputSchema: specTool.inputSchema
          ? cloneSchema(specTool.inputSchema as Record<string, any>)
          : null,
        outputSchema: specTool.outputSchema
          ? cloneSchema(specTool.outputSchema as Record<string, any>)
          : null,
        annotations: normalizeAnnotations(specTool.annotations),
        exposedTo: registerOptions?.exposedTo ? [...registerOptions.exposedTo] : undefined,
        execute: specTool.execute,
      };
      if (this.tools.has(entry.name)) {
        return Promise.reject(
          createInvalidStateError(
            `[WebMCPPolyfill] A tool named "${entry.name}" is already registered`
          )
        );
      }
    } else {
      throw new Error(
        '[WebMCPPolyfill] Invalid tool registration: provide an `execute` function on the tool or a legacy handler callback'
      );
    }

    const signal = registerOptions?.signal;
    if (signal?.aborted) {
      return Promise.resolve();
    }

    this.tools.set(entry.name, entry);
    this.emitToolChange();

    if (signal) {
      signal.addEventListener(
        'abort',
        () => {
          const current = this.tools.get(entry.name);
          if (current && current.registrationId === entry.registrationId) {
            this.tools.delete(entry.name);
            this.emitToolChange();
          }
        },
        { once: true }
      );
    }

    if (this.nativeToolManager && typeof this.nativeToolManager.registerTool === 'function') {
      const draftTool: ToolManagerTool<any, any> = {
        name: entry.name,
        naturalLanguageProperties: {
          title: entry.title || undefined,
          description: entry.description,
          inputSchema: entry.inputSchema ?? { type: 'object', properties: {} },
          outputSchema: entry.outputSchema ?? { type: 'object' },
          annotations: entry.annotations ?? undefined,
        },
        execute: entry.execute,
      };
      const draftOptions: ToolManagerRegisterToolOptions | undefined = registerOptions
        ? {
            exposedToOrigins: registerOptions.exposedTo,
            signal: registerOptions.signal,
          }
        : undefined;
      return Promise.resolve(this.nativeToolManager.registerTool(draftTool, draftOptions)).then(
        () => undefined
      );
    }

    return Promise.resolve();
  }

  /**
   * Signals that tool consumers should wait until `promise` settles before reading tools.
   */
  waitForToolsUntil(promise: Promise<any>): void {
    const wrapped = Promise.resolve(promise)
      .catch(() => undefined)
      .finally(() => {
        this.pendingReadyPromises.delete(wrapped);
      });
    this.pendingReadyPromises.add(wrapped);

    if (this.nativeToolManager && typeof this.nativeToolManager.waitForToolsUntil === 'function') {
      this.nativeToolManager.waitForToolsUntil(promise);
    }
  }

  /**
   * Returns a snapshot list of registered tools (`webmcp-types@0.2.1` `ModelContext.getTools`).
   */
  async getTools(options?: SpecModelContextGetToolOptions): Promise<SpecTool[]> {
    if (this.pendingReadyPromises.size > 0) {
      await Promise.allSettled(Array.from(this.pendingReadyPromises));
    }

    if (
      options?.fromOrigins &&
      options.fromOrigins.length > 0 &&
      this.origin &&
      !options.fromOrigins.includes(this.origin)
    ) {
      return [];
    }

    const snapshots: SpecTool[] = [];
    for (const entry of this.tools.values()) {
      const snapshot: SpecTool = Object.freeze({
        name: entry.name,
        title: entry.title,
        description: entry.description,
        inputSchema: cloneSchema(entry.inputSchema),
        outputSchema: cloneSchema(entry.outputSchema),
        source: this.sourceWindow,
        origin: this.origin,
        annotations: cloneSchema(entry.annotations),
      });
      this.toolSnapshots.set(snapshot, entry.registrationId);
      snapshots.push(snapshot);
    }

    return snapshots;
  }

  /**
   * Executes a registered tool snapshot returned by `getTools()` and returns its serialized string output
   * (`webmcp-types@0.2.1` `ModelContext.executeTool`).
   */
  async executeTool(
    tool: SpecTool,
    inputObject: object = {},
    options?: SpecModelContextExecuteToolOptions
  ): Promise<string> {
    if (!tool || !tool.name) {
      throw new Error('[WebMCPPolyfill] Invalid tool passed to executeTool');
    }

    const entry = this.tools.get(tool.name);
    if (!entry) {
      throw new Error(`[WebMCPPolyfill] Tool not found: ${tool.name}`);
    }

    const expectedRegistrationId = this.toolSnapshots.get(tool);
    if (expectedRegistrationId && entry.registrationId !== expectedRegistrationId) {
      throw new Error(
        `[WebMCPPolyfill] Tool registration for "${tool.name}" is no longer active`
      );
    }

    const signal = options?.signal ?? new AbortController().signal;
    if (signal.aborted) {
      this.emitToolCancel(entry.name);
      throw createAbortError(`Tool "${entry.name}" execution aborted`);
    }

    this.emitToolActivated(entry.name);

    const onAbort = () => {
      this.emitToolCancel(entry.name);
    };
    signal.addEventListener('abort', onAbort, { once: true });

    try {
      const output = await entry.execute(inputObject ?? {}, { signal });
      if (signal.aborted) {
        throw createAbortError(`Tool "${entry.name}" execution aborted`);
      }
      if (typeof output === 'string') return output;
      if (output === undefined) return '';
      return JSON.stringify(output);
    } finally {
      signal.removeEventListener('abort', onAbort);
    }
  }

  /**
   * Unregisters a registered tool by name (legacy convenience API).
   */
  unregisterTool(name: string): boolean {
    const deleted = this.tools.delete(name);
    if (deleted) {
      this.emitToolChange();
    }
    return deleted;
  }

  /**
   * Lists all registered tool definitions in legacy SDK format.
   */
  listTools(): WebMCPToolDefinition[] {
    return Array.from(this.tools.values()).map((entry) => ({
      name: entry.name,
      description: entry.description,
      inputSchema: (entry.inputSchema
        ? cloneSchema(entry.inputSchema)
        : { type: 'object', properties: {} }) as WebMCPToolDefinition['inputSchema'],
    }));
  }

  /**
   * Invokes a registered tool by name and returns the raw handler result (legacy SDK API).
   */
  async callTool(name: string, params: Record<string, any> = {}): Promise<any> {
    const entry = this.tools.get(name);
    if (!entry) {
      throw new Error(`[WebMCPPolyfill] Tool not found: ${name}`);
    }
    const signal = new AbortController().signal;
    this.emitToolActivated(entry.name);
    return await entry.execute(params, { signal });
  }

  /**
   * Creates a forward-compatible `window.toolManager` view (Dec 24, 2026 spec draft)
   * sharing this polyfill's underlying tool registry.
   *
   * @experimental Based on the Dec 24, 2026 W3C WebMCP specification draft.
   */
  createToolManager(): ToolManagerLike {
    const self = this;
    const manager: ToolManagerLike & { [POLYFILL_MARKER]: true } = {
      [POLYFILL_MARKER]: true,
      registerTool(
        tool: ToolManagerTool<any, any>,
        options?: ToolManagerRegisterToolOptions
      ): Promise<undefined> {
        if (!tool || typeof tool !== 'object' || !tool.name) {
          throw new Error('[WebMCPPolyfill] Invalid ToolManagerTool: missing name');
        }
        if (typeof tool.execute !== 'function') {
          throw new Error('[WebMCPPolyfill] Invalid ToolManagerTool: missing execute callback');
        }

        const nlp = tool.naturalLanguageProperties;
        const specTool: SpecModelContextTool<any, any> = {
          name: tool.name,
          title: nlp?.title,
          description: nlp?.description ?? '',
          inputSchema: nlp?.inputSchema,
          outputSchema: nlp?.outputSchema,
          annotations: normalizeAnnotations(nlp?.annotations) ?? undefined,
          execute: tool.execute,
        };

        return self
          .registerTool(specTool, {
            signal: options?.signal,
            exposedTo: options?.exposedToOrigins,
          })
          .then(() => undefined);
      },
      waitForToolsUntil(promise: Promise<any>): void {
        self.waitForToolsUntil(promise);
      },
    };
    return manager;
  }

  private emitToolChange(): void {
    const event = new Event('toolchange');
    if (typeof this.ontoolchange === 'function') {
      this.ontoolchange.call(this, event);
    }
    this.dispatchEvent(event);
  }

  private emitToolActivated(toolName: string): void {
    const event = createToolEvent('toolactivated', toolName);
    if (typeof this.ontoolactivated === 'function') {
      this.ontoolactivated.call(this, event);
    }
    this.dispatchEvent(event);
  }

  private emitToolCancel(toolName: string): void {
    const event = createToolEvent('toolcancel', toolName);
    if (typeof this.ontoolcancel === 'function') {
      this.ontoolcancel.call(this, event);
    }
    this.dispatchEvent(event);
  }
}

/**
 * Wraps an existing `ModelContext` / `SpecModelContext` as a forward-compatible `ToolManagerLike`.
 */
function createToolManagerAdapter(context: any): ToolManagerLike {
  const manager: ToolManagerLike & { [POLYFILL_MARKER]: true } = {
    [POLYFILL_MARKER]: true,
    registerTool(
      tool: ToolManagerTool<any, any>,
      options?: ToolManagerRegisterToolOptions
    ): Promise<undefined> {
      if (!tool || typeof tool !== 'object' || !tool.name || typeof tool.execute !== 'function') {
        throw new Error('[WebMCPPolyfill] Invalid ToolManagerTool');
      }
      const nlp = tool.naturalLanguageProperties;
      const specTool: SpecModelContextTool<any, any> = {
        name: tool.name,
        title: nlp?.title,
        description: nlp?.description ?? '',
        inputSchema: nlp?.inputSchema,
        outputSchema: nlp?.outputSchema,
        annotations: normalizeAnnotations(nlp?.annotations) ?? undefined,
        execute: tool.execute,
      };
      if (
        typeof context.getTools !== 'function' &&
        typeof context.registerTool === 'function' &&
        context.registerTool.length >= 2
      ) {
        if (
          typeof context.listTools === 'function' &&
          context.listTools().some((t: any) => t?.name === tool.name)
        ) {
          return Promise.reject(
            createInvalidStateError(
              `[WebMCPPolyfill] A tool named "${tool.name}" is already registered`
            )
          );
        }
        const legacyDef: WebMCPToolDefinition = {
          name: tool.name,
          description: nlp?.description ?? '',
          inputSchema: (nlp?.inputSchema ?? {
            type: 'object',
            properties: {},
          }) as WebMCPToolDefinition['inputSchema'],
        };
        const signal = options?.signal ?? new AbortController().signal;
        return Promise.resolve(
          context.registerTool(legacyDef, (args: Record<string, any>) =>
            tool.execute(args, { signal })
          )
        ).then(() => undefined);
      }
      return Promise.resolve(
        context.registerTool(specTool, {
          signal: options?.signal,
          exposedTo: options?.exposedToOrigins,
        })
      ).then(() => undefined);
    },
    waitForToolsUntil(promise: Promise<any>): void {
      if (typeof context.waitForToolsUntil === 'function') {
        context.waitForToolsUntil(promise);
      }
    },
  };
  return manager;
}

/**
 * Installs the WebMCP polyfill on `document.modelContext` (current primary surface per `webmcp-types@0.2.1`),
 * exposes forward-compatible `window.toolManager` (Dec 24, 2026 spec draft), and mirrors onto legacy
 * `navigator.modelContext` for backwards compatibility — without ever overwriting native implementations.
 *
 * Returns the active model context.
 */
export function injectWebMCPPolyfill(targetWindow?: any): WebMCPPolyfill {
  const win = targetWindow ?? (typeof window !== 'undefined' ? window : null);
  if (!win) {
    return new WebMCPPolyfill();
  }

  const doc = win.document;
  const nav = win.navigator;

  const existingDocContext = doc?.modelContext;
  const existingNavContext = nav?.modelContext;
  const existingToolManager = win.toolManager;

  // 1. If document.modelContext already exists (native or previously injected), reuse it without overwriting.
  if (existingDocContext) {
    if (!existingToolManager) {
      const tm =
        existingDocContext instanceof WebMCPPolyfill
          ? existingDocContext.createToolManager()
          : createToolManagerAdapter(existingDocContext);
      defineReadonlyProperty(win, 'toolManager', tm);
    }
    if (nav && !existingNavContext) {
      defineReadonlyProperty(nav, 'modelContext', existingDocContext);
    }
    return existingDocContext;
  }

  // 2. Legacy fallback: if navigator.modelContext already exists and document.modelContext does not, reuse it.
  if (existingNavContext) {
    if (doc) {
      defineReadonlyProperty(doc, 'modelContext', existingNavContext);
      if (!isPolyfillObject(existingNavContext)) {
        mirroredSurfaceMap.set(existingNavContext, 'navigator.modelContext');
      }
    }
    if (!existingToolManager) {
      const tm =
        existingNavContext instanceof WebMCPPolyfill
          ? existingNavContext.createToolManager()
          : createToolManagerAdapter(existingNavContext);
      defineReadonlyProperty(win, 'toolManager', tm);
    }
    return existingNavContext;
  }

  // 3. No modelContext exists yet: install polyfill on document.modelContext (primary),
  //    expose window.toolManager (forward-compatible draft), and mirror onto navigator.modelContext (legacy).
  const origin = typeof win.location?.origin === 'string' ? win.location.origin : '';
  const polyfill = new WebMCPPolyfill({
    source: win,
    origin,
    nativeToolManager:
      existingToolManager && !isPolyfillObject(existingToolManager)
        ? existingToolManager
        : undefined,
  });

  if (doc) {
    defineReadonlyProperty(doc, 'modelContext', polyfill);
  }

  if (!existingToolManager) {
    defineReadonlyProperty(win, 'toolManager', polyfill.createToolManager());
  }

  if (nav) {
    defineReadonlyProperty(nav, 'modelContext', polyfill);
  }

  return polyfill;
}

/**
 * Resolves the active WebMCP surface on `targetWindow` (defaulting to global `window`).
 *
 * Preference order:
 * 1. Native `document.modelContext` (current spec surface per `webmcp-types@0.2.1`)
 * 2. Native `window.toolManager` (Dec 24, 2026 spec draft, forward-compatible)
 * 3. Native `navigator.modelContext` (legacy fallback; deprecated Chrome 150, removed Chrome 152)
 * 4. Installed `WebMCPPolyfill` (`surface: 'polyfill'`)
 */
export function getModelContext(targetWindow?: any): ResolvedModelContext {
  const win = targetWindow ?? (typeof window !== 'undefined' ? window : null);

  if (win) {
    const docContext = win.document?.modelContext;
    if (docContext && !isPolyfillObject(docContext)) {
      const mirroredOrigin = mirroredSurfaceMap.get(docContext);
      if (mirroredOrigin) {
        return { context: docContext, surface: mirroredOrigin };
      }
      return { context: docContext, surface: 'document.modelContext' };
    }

    const toolManager = win.toolManager;
    if (toolManager && !isPolyfillObject(toolManager)) {
      return { context: toolManager, surface: 'window.toolManager' };
    }

    const navContext = win.navigator?.modelContext;
    if (navContext && !isPolyfillObject(navContext)) {
      return { context: navContext, surface: 'navigator.modelContext' };
    }
  }

  const polyfill = injectWebMCPPolyfill(win);
  return { context: polyfill, surface: 'polyfill' };
}
