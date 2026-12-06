import { refreshSessionSingleFlight } from './api-client';
import { resolveChatWsUrl, type ServerConfig } from './server-config';

export type WsStatus = 'connecting' | 'connected' | 'disconnected' | 'auth-failed';
export type WsEventHandler = (payload: any) => void;

export interface WebSocketFactory {
  (url: string): WebSocket;
}

export class MobileWsClient {
  private socket: WebSocket | null = null;
  private token: string | null = null;
  private status: WsStatus = 'disconnected';
  private reconnectAttempt = 0;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private heartbeatTimer: ReturnType<typeof setInterval> | null = null;
  private listeners = new Map<string, Set<WsEventHandler>>();
  private subscribedChannels = new Set<string>();
  private queuedFrames: Array<{ type: string; payload: Record<string, unknown> }> = [];
  private explicitlyClosed = false;

  constructor(
    private getServerConfig: () => ServerConfig,
    private wsFactory: WebSocketFactory = (url) => new WebSocket(url)
  ) {}

  getStatus(): WsStatus {
    return this.status;
  }

  on(event: string, handler: WsEventHandler): () => void {
    if (!this.listeners.has(event)) {
      this.listeners.set(event, new Set());
    }
    this.listeners.get(event)!.add(handler);
    return () => {
      this.listeners.get(event)?.delete(handler);
    };
  }

  private emit(event: string, data?: unknown): void {
    this.listeners.get(event)?.forEach((fn) => {
      try {
        fn(data);
      } catch {
        // Isolate handler errors
      }
    });
  }

  private setStatus(next: WsStatus): void {
    if (this.status !== next) {
      this.status = next;
      this.emit('status', next);
    }
  }

  connect(token: string): void {
    if (
      this.socket &&
      (this.socket.readyState === 0 || this.socket.readyState === 1) &&
      this.token === token
    ) {
      return;
    }
    this.token = token;
    this.explicitlyClosed = false;
    this.openSocket();
  }

  disconnect(): void {
    this.explicitlyClosed = true;
    this.token = null;
    this.cleanup();
    this.setStatus('disconnected');
  }

  subscribeChannel(conversationId: string): void {
    if (!conversationId) return;
    this.subscribedChannels.add(conversationId);
    this.sendFrame('channel.subscribe', { conversationId });
  }

  sendTyping(conversationId: string, active: boolean): void {
    if (!conversationId) return;
    this.sendFrame(active ? 'typing.start' : 'typing.stop', { conversationId });
  }

  sendFrame(type: string, payload: Record<string, unknown>): void {
    if (this.socket && this.socket.readyState === 1) {
      this.socket.send(JSON.stringify({ type, payload }));
    } else {
      this.queuedFrames.push({ type, payload });
    }
  }

  private openSocket(): void {
    if (!this.token || this.explicitlyClosed) return;
    this.cleanup();
    this.setStatus('connecting');

    const base = resolveChatWsUrl(this.getServerConfig()).replace(/\/+$/, '');
    const url = `${base}?token=${encodeURIComponent(this.token)}`;

    try {
      this.socket = this.wsFactory(url);
    } catch {
      this.setStatus('disconnected');
      this.scheduleReconnect();
      return;
    }

    this.socket.onopen = () => {
      this.reconnectAttempt = 0;
      this.setStatus('connected');
      this.startHeartbeat();
      for (const ch of this.subscribedChannels) {
        this.sendFrame('channel.subscribe', { conversationId: ch });
      }
      while (this.queuedFrames.length > 0) {
        const frame = this.queuedFrames.shift()!;
        this.sendFrame(frame.type, frame.payload);
      }
      this.emit('open');
    };

    this.socket.onmessage = (event) => {
      try {
        const parsed = JSON.parse(String(event.data));
        if (parsed?.type) {
          this.emit(parsed.type, parsed.payload ?? parsed);
        }
      } catch {
        // Ignore malformed WS frames
      }
    };

    this.socket.onclose = async (event) => {
      this.stopHeartbeat();
      if (this.explicitlyClosed) {
        this.setStatus('disconnected');
        return;
      }
      if (event.code === 4401) {
        const refreshed = await refreshSessionSingleFlight();
        if (refreshed?.accessToken) {
          this.token = refreshed.accessToken;
          this.openSocket();
          return;
        }
        this.setStatus('auth-failed');
        return;
      }
      this.setStatus('disconnected');
      this.scheduleReconnect();
    };

    this.socket.onerror = () => {
      // onclose handles reconnect
    };
  }

  private startHeartbeat(): void {
    this.stopHeartbeat();
    this.heartbeatTimer = setInterval(() => {
      if (this.socket?.readyState === 1) {
        this.socket.send(JSON.stringify({ type: 'ping' }));
      }
    }, 25_000);
  }

  private stopHeartbeat(): void {
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
  }

  private cleanup(): void {
    this.stopHeartbeat();
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.socket) {
      this.socket.onopen = null;
      this.socket.onmessage = null;
      this.socket.onclose = null;
      this.socket.onerror = null;
      try {
        this.socket.close();
      } catch {
        // Ignore
      }
      this.socket = null;
    }
  }

  private scheduleReconnect(): void {
    if (this.explicitlyClosed || this.reconnectTimer) return;
    const delay = Math.min(1000 * Math.pow(2, this.reconnectAttempt), 15_000);
    this.reconnectAttempt += 1;
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      this.openSocket();
    }, delay);
  }
}
