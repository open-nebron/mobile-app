import { describe, it, expect } from 'vitest';
import { resolveNotificationDeepLink } from '../notification-routing';
import { resolveServiceUrl, type ServerConfig } from '../server-config';

describe('Mobile push notifications routing & service URLs (NOTIF-3)', () => {
  const gatewayCfg: ServerConfig = {
    mode: 'gateway',
    gatewayUrl: 'https://app.nebron.test',
    directHost: '10.0.2.2',
  };
  const directCfg: ServerConfig = {
    mode: 'direct',
    gatewayUrl: 'http://10.0.2.2:8088',
    directHost: '192.168.1.10',
  };

  it('resolves notifications service URLs in both direct and gateway mode', () => {
    expect(resolveServiceUrl('notifications', '/notifications/mobile/subscribe', directCfg)).toBe(
      'http://192.168.1.10:4008/notifications/mobile/subscribe'
    );
    expect(resolveServiceUrl('notifications', '/notifications/mobile/subscribe', gatewayCfg)).toBe(
      'https://app.nebron.test/api/notifications/notifications/mobile/subscribe'
    );
  });

  it('maps Chat, Call, Post, and Reel notification payloads to exact deep links', () => {
    expect(
      resolveNotificationDeepLink({
        url: '/chat/conv-123',
        conversationId: 'conv-123',
        type: 'chat.message.created',
      })
    ).toBe('/chat/conv-123');

    expect(
      resolveNotificationDeepLink({
        url: '/incoming-call/call-456',
        callId: 'call-456',
        type: 'voice.call.ringing',
      })
    ).toBe('/incoming-call/call-456');

    expect(
      resolveNotificationDeepLink({
        url: '/posts/post-789',
        postId: 'post-789',
        type: 'core.post.liked',
      })
    ).toBe('/posts/post-789');

    expect(
      resolveNotificationDeepLink({
        url: '/reels/reel-321',
        reelId: 'reel-321',
        type: 'core.comment.created',
      })
    ).toBe('/reels/reel-321');
  });

  it('falls back gracefully when url is omitted or points to live/user activity', () => {
    expect(resolveNotificationDeepLink({ conversationId: 'dm-1' })).toBe('/chat/dm-1');
    expect(resolveNotificationDeepLink({ callId: 'call-9' })).toBe('/incoming-call/call-9');
    expect(resolveNotificationDeepLink({ postId: 'p-1' })).toBe('/posts/p-1');
    expect(resolveNotificationDeepLink({ reelId: 'r-1' })).toBe('/reels/r-1');
    expect(resolveNotificationDeepLink({ url: '/live/stream-42', streamId: 'stream-42' })).toBe(
      '/live?streamId=stream-42'
    );
    expect(
      resolveNotificationDeepLink({ type: 'core.user.followed', followerId: 'u-55' })
    ).toBe('/users/u-55');
    expect(resolveNotificationDeepLink({})).toBe('/notifications');
    expect(resolveNotificationDeepLink(null)).toBeNull();
  });
});
