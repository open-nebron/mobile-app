import { describe, it, expect } from 'vitest';
import {
  getDefaultServerConfig,
  normalizeMediaUrl,
  normalizeMediaUrlsDeep,
  resolveChatWsUrl,
  resolveLivekitWsUrl,
  resolveServiceUrl,
  type ServerConfig,
} from '../server-config';

describe('server-config', () => {
  const gatewayConfig: ServerConfig = {
    mode: 'gateway',
    gatewayUrl: 'https://my-tunnel.trycloudflare.com/',
    directHost: '10.0.2.2',
  };

  const directAndroidConfig: ServerConfig = {
    mode: 'direct',
    gatewayUrl: 'http://10.0.2.2:8088',
    directHost: '10.0.2.2',
  };

  it('uses 10.0.2.2 default direct host for android emulator', () => {
    const cfg = getDefaultServerConfig('android');
    expect(cfg.mode).toBe('direct');
    expect(cfg.directHost).toBe('10.0.2.2');
  });

  it('resolves gateway service URLs with /api/* prefixes', () => {
    expect(resolveServiceUrl('auth', '/login', gatewayConfig)).toBe(
      'https://my-tunnel.trycloudflare.com/api/auth/login'
    );
    expect(resolveServiceUrl('core', '/posts/feed', gatewayConfig)).toBe(
      'https://my-tunnel.trycloudflare.com/api/core/posts/feed'
    );
    expect(resolveServiceUrl('spaces', '/spaces', gatewayConfig)).toBe(
      'https://my-tunnel.trycloudflare.com/api/spaces/spaces'
    );
  });

  it('resolves direct service ports including auth /auth prefix', () => {
    expect(resolveServiceUrl('auth', '/login', directAndroidConfig)).toBe(
      'http://10.0.2.2:4001/auth/login'
    );
    expect(resolveServiceUrl('auth', '/auth/refresh', directAndroidConfig)).toBe(
      'http://10.0.2.2:4001/auth/refresh'
    );
    expect(resolveServiceUrl('core', '/me', directAndroidConfig)).toBe(
      'http://10.0.2.2:4002/me'
    );
    expect(resolveServiceUrl('chat', '/conversations', directAndroidConfig)).toBe(
      'http://10.0.2.2:4003/conversations'
    );
  });

  it('resolves WebSocket endpoint for both gateway wss and direct ws', () => {
    expect(resolveChatWsUrl(gatewayConfig)).toBe('wss://my-tunnel.trycloudflare.com/ws');
    expect(resolveChatWsUrl(directAndroidConfig)).toBe('ws://10.0.2.2:4003/ws');
    expect(resolveLivekitWsUrl(gatewayConfig, 'ws://localhost:7880')).toBe(
      'wss://my-tunnel.trycloudflare.com'
    );
    expect(resolveLivekitWsUrl(directAndroidConfig, 'ws://localhost:7880')).toBe(
      'ws://10.0.2.2:7880'
    );
  });

  it('normalizes localhost:9000 and stale trycloudflare media URLs cleanly', () => {
    expect(
      normalizeMediaUrl('http://localhost:9000/nebron-media/avatars/a.jpg', gatewayConfig)
    ).toBe('https://my-tunnel.trycloudflare.com/nebron-media/avatars/a.jpg');

    expect(
      normalizeMediaUrl('http://localhost:9000/nebron-media', gatewayConfig)
    ).toBe('https://my-tunnel.trycloudflare.com/nebron-media');

    expect(
      normalizeMediaUrl(
        'https://old-host.trycloudflare.com/nebron-media/posts/p.png',
        directAndroidConfig
      )
    ).toBe('http://10.0.2.2:9000/nebron-media/posts/p.png');

    expect(
      normalizeMediaUrlsDeep(
        {
          avatarUrl: 'http://127.0.0.1:9000/nebron-media/u.jpg',
          items: [{ imageUrl: '/nebron-media/post.png' }],
        },
        gatewayConfig
      )
    ).toEqual({
      avatarUrl: 'https://my-tunnel.trycloudflare.com/nebron-media/u.jpg',
      items: [{ imageUrl: 'https://my-tunnel.trycloudflare.com/nebron-media/post.png' }],
    });
  });
});
