// The small part of the ws package that we use (so we don't need its types package).
declare module 'ws' {
  import type { IncomingMessage } from 'node:http';
  import type { Duplex } from 'node:stream';
  export class WebSocket {
    readonly readyState: number; readonly bufferedAmount: number;
    static readonly OPEN: number;
    constructor(url: string, options?: { headers?: Record<string, string> });
    send(data: string): void; close(code?: number, reason?: string): void; terminate(): void; ping(): void;
    on(event: 'message', f: (data: Buffer, isBinary: boolean) => void): this;
    on(event: 'close', f: (code: number, reason: Buffer) => void): this;
    on(event: 'open' | 'pong', f: () => void): this; on(event: 'error', f: (e: Error) => void): this;
  }
  export class WebSocketServer {
    constructor(options: { noServer: true; maxPayload: number; perMessageDeflate: false });
    handleUpgrade(req: IncomingMessage, socket: Duplex, head: Buffer, f: (ws: WebSocket) => void): void;
    close(): void;
  }
}
