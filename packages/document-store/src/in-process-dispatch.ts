import type { IncomingMessage, ServerResponse } from 'node:http';
import { Readable, Writable } from 'node:stream';

export interface InProcessRequest {
  method?: string;
  url: string;
  headers?: Record<string, string>;
  body?: Buffer;
}

export interface InProcessResponse {
  status: number;
  headers: Record<string, string>;
  body: Buffer;
}

/**
 * 进程内模拟 IncomingMessage / ServerResponse 调用 HTTP 路由处理器。
 * 流中途销毁或 Content-Length 与实收字节不一致时拒绝，绝不返回 200 + 半截响应。
 */
export async function runInProcessHandler(
  req: InProcessRequest,
  invoke: (request: IncomingMessage, response: ServerResponse) => boolean,
): Promise<InProcessResponse | null> {
  const bodyBuf = req.body;
  const readable = new Readable({
    read() {
      if (bodyBuf && bodyBuf.byteLength > 0) this.push(bodyBuf);
      this.push(null);
    },
  }) as unknown as IncomingMessage;
  const lowerHeaders: Record<string, string> = {};
  for (const [k, v] of Object.entries(req.headers ?? {})) lowerHeaders[k.toLowerCase()] = v;
  readable.method = req.method ?? 'GET';
  readable.url = req.url;
  readable.headers = lowerHeaders;

  const chunks: Buffer[] = [];
  const resHeaders: Record<string, string> = {};
  let status = 200;
  let headersSent = false;
  let settled = false;
  let resolveDone!: () => void;
  let rejectDone!: (error: Error) => void;
  const done = new Promise<void>((resolve, reject) => {
    resolveDone = () => { if (!settled) { settled = true; resolve(); } };
    rejectDone = (err: Error) => { if (!settled) { settled = true; reject(err); } };
  });

  const writable = new Writable({
    write(chunk, encoding, callback) {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk, encoding));
      callback();
    },
    final(callback) {
      callback();
      resolveDone();
    },
  }) as unknown as ServerResponse;
  writable.statusCode = 200;
  Object.defineProperty(writable, 'headersSent', { get: () => headersSent, configurable: true });
  writable.setHeader = ((name: string, value: string | number | readonly string[]) => {
    resHeaders[name.toLowerCase()] = Array.isArray(value) ? value.join(', ') : String(value);
    return writable;
  }) as ServerResponse['setHeader'];
  writable.getHeader = ((name: string) => resHeaders[name.toLowerCase()]) as ServerResponse['getHeader'];
  writable.removeHeader = ((name: string) => { delete resHeaders[name.toLowerCase()]; }) as ServerResponse['removeHeader'];
  writable.writeHead = ((code: number, headers?: Record<string, string | number | readonly string[]>) => {
    status = code;
    writable.statusCode = code;
    headersSent = true;
    if (headers && typeof headers === 'object') {
      for (const [k, v] of Object.entries(headers)) {
        if (v !== undefined) resHeaders[k.toLowerCase()] = Array.isArray(v) ? v.join(', ') : String(v);
      }
    }
    return writable;
  }) as ServerResponse['writeHead'];
  const origDestroy = writable.destroy.bind(writable);
  writable.destroy = ((error?: Error) => {
    rejectDone(error instanceof Error ? error : new Error('response stream destroyed'));
    return origDestroy(error);
  }) as ServerResponse['destroy'];

  if (!invoke(readable, writable)) return null;
  await done;
  const body = Buffer.concat(chunks);
  const expectedLength = resHeaders['content-length'] !== undefined ? Number(resHeaders['content-length']) : NaN;
  if ((req.method ?? 'GET') !== 'HEAD' && status === 200 && Number.isFinite(expectedLength) && body.byteLength !== expectedLength) {
    throw new Error(`truncated dispatch response: expected ${expectedLength} bytes, got ${body.byteLength}`);
  }
  return { status, headers: resHeaders, body };
}
