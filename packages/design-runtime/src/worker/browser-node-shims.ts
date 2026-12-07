/**
 * Browser environment adapters used by the shipped happy-dom worker build.
 * DOM parsing and CSS editing do not need Node I/O. VM evaluation stays disabled.
 * These preserve the original worker's small adapters; happy-dom itself comes from npm.
 */
interface BrowserProcessShim {
  platform: string;
  arch: string;
  argv: string[];
  env: Record<string, string>;
  versions: Record<string, string>;
  on(): void;
  off(): void;
  cwd(): string;
}
interface BrowserHost {
  setImmediate?: (run: (...args: unknown[]) => void, ...args: unknown[]) => ReturnType<typeof setTimeout>;
  clearImmediate?: (id: ReturnType<typeof setTimeout>) => void;
  process?: BrowserProcessShim;
  Blob: typeof globalThis.Blob;
  TextEncoder: typeof globalThis.TextEncoder;
  TextDecoder: typeof globalThis.TextDecoder;
  URL: typeof globalThis.URL;
  URLSearchParams: typeof globalThis.URLSearchParams;
  ReadableStream: typeof globalThis.ReadableStream;
  crypto: Crypto;
}
// 运行时保证：worker 宿主只需这些浏览器适配字段，缺失的 setImmediate / process 在下方补齐。
const host = globalThis as object as BrowserHost;
if (!host.setImmediate) {
  host.setImmediate = (run: (...args: unknown[]) => void, ...args: unknown[]): ReturnType<typeof setTimeout> => setTimeout(run, 0, ...args);
  host.clearImmediate = (id: ReturnType<typeof setTimeout>): void => clearTimeout(id);
}
if (!host.process) {
  host.process = {platform: 'browser', arch: '', argv: [], env: {}, versions: {}, on() {}, off() {}, cwd: () => '/'};
}
export class Buffer extends Uint8Array {
  static from(source: string | ArrayLike<number> | ArrayBuffer | Iterable<number>, ..._options: unknown[]): Uint8Array<ArrayBuffer> {
    // 运行时保证：Uint8Array 构造函数同时接受字符串以外的 ArrayBuffer / ArrayLike / Iterable。
    return typeof source === 'string' ? new TextEncoder().encode(source) : new Uint8Array(source as ArrayBuffer | ArrayLike<number>);
  }
  static isBuffer(_input?: unknown): boolean { return false; }
  static concat(items: Uint8Array[]): Uint8Array {
    const joined = new Uint8Array(items.reduce((length,item) => length + item.length,0));
    let offset=0;
    for (const item of items) { joined.set(item, offset); offset += item.length; }
    return joined;
  }
  static alloc(length: number): Uint8Array { return new Uint8Array(length); }
}
export const Blob = host.Blob;
export const TextEncoder = host.TextEncoder;
export const TextDecoder = host.TextDecoder;
export const URL = host.URL;
export const URLSearchParams = host.URLSearchParams;
export const ReadableStream = host.ReadableStream;
export const webcrypto = host.crypto;
export const cryptoShim = {webcrypto, randomUUID: () => host.crypto.randomUUID()};
export const fsShim = {promises: {}};
const join = (...segments: string[]) => segments.join('/');
export const pathShim = {join, resolve: join, sep: '/', dirname: (path: string) => path, basename: (path: string) => path, extname: () => ''};
class DisabledStream {}
export const streamShim = {Readable: DisabledStream, Writable: DisabledStream, Transform: DisabledStream, PassThrough: DisabledStream, pipeline() {}};
export class Script {
  constructor(..._args: unknown[]) {}
  runInContext(..._args: unknown[]): void {}
}
export const vmShim = {Script, createContext() {}, isContext: () => false};
export class PerformanceObserver {
  constructor(..._args: unknown[]) {}
  observe(..._args: unknown[]) {} disconnect() {} takeRecords() {return [];}
}
export class PerformanceEntry {}
export class WebSocket {
  constructor(..._args: unknown[]) {}
}
export const unavailableIo = {};
export const isIP = (_address: string) => 0;
export const spawnSync = (..._args: unknown[]) => ({status: 1});

export const childProcessShim = {spawnSync};

// MineDesign: happy-dom 21 修复版本新增的 URL API；Worker 继续不提供 Node I/O。
export function domainToASCII(domain: string): string {
  try { return new globalThis.URL(`http://${domain}`).hostname; } catch { return ""; }
}
