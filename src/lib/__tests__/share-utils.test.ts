import { describe, it, expect } from 'vitest';
import {
  buildExternalSharePayload,
  buildInAppChatMessage,
  buildShareLink,
  normalizeShareUrl,
  parseNebronLink,
  resolvePublicWebBaseUrl,
} from '../share-utils';

describe('share-utils', () => {
  const gatewayConfig = {
    mode: 'gateway' as const,
    gatewayUrl: 'https://demo-tunnel.trycloudflare.com/',
    directHost: '10.0.2.2',
  };

  const directConfig = {
    mode: 'direct' as const,
    gatewayUrl: 'http://10.0.2.2:8088',
    directHost: '10.0.2.2',
  };

  it('resolves public gateway URL and rewrites localhost/dev origins cleanly', () => {
    expect(resolvePublicWebBaseUrl(gatewayConfig)).toBe('https://demo-tunnel.trycloudflare.com');
    expect(resolvePublicWebBaseUrl(directConfig)).toBe('https://nebron.com');

    expect(
      normalizeShareUrl(
        'http://localhost:3000/posts/6750abc',
        'https://nebron.com/posts/6750abc',
        gatewayConfig
      )
    ).toBe('https://demo-tunnel.trycloudflare.com/posts/6750abc');

    expect(
      normalizeShareUrl(
        'https://app.nebron.com/reels/r1',
        'https://nebron.com/reels/r1',
        gatewayConfig
      )
    ).toBe('https://app.nebron.com/reels/r1');
  });

  it('builds proper canonical links for posts, reels, servers, groups, profiles, stories, comments, and live', () => {
    expect(buildShareLink({ kind: 'post', id: 'p1' }, gatewayConfig)).toBe(
      'https://demo-tunnel.trycloudflare.com/posts/p1'
    );
    expect(buildShareLink({ kind: 'reel', id: 'r1' }, gatewayConfig)).toBe(
      'https://demo-tunnel.trycloudflare.com/reels/r1'
    );
    expect(
      buildShareLink({ kind: 'space_invite', spaceName: 'Dev Hub', code: 'INV123' }, gatewayConfig)
    ).toBe('https://demo-tunnel.trycloudflare.com/join/INV123');
    expect(
      buildShareLink(
        {
          kind: 'space_invite',
          spaceName: 'Dev Hub',
          code: 'INV123',
          url: 'http://localhost:3000/spaces/join/INV123',
        },
        gatewayConfig
      )
    ).toBe('https://demo-tunnel.trycloudflare.com/spaces/join/INV123');
    expect(
      buildShareLink(
        { kind: 'profile', userId: 'u1', username: 'mahesh', isPrivate: false },
        gatewayConfig
      )
    ).toBe('https://demo-tunnel.trycloudflare.com/mahesh');
    expect(
      buildShareLink(
        { kind: 'profile', userId: 'u1', username: 'mahesh', isPrivate: true },
        gatewayConfig
      )
    ).toBe('https://demo-tunnel.trycloudflare.com/u/u1');
    expect(
      buildShareLink(
        { kind: 'comment', commentId: 'c9', parentId: 'r1', parentType: 'reel', body: 'Nice!' },
        gatewayConfig
      )
    ).toBe('https://demo-tunnel.trycloudflare.com/reels/r1#comment-c9');
    expect(buildShareLink({ kind: 'live', streamId: 'l1', title: 'QA' }, gatewayConfig)).toBe(
      'https://demo-tunnel.trycloudflare.com/live/l1'
    );
    expect(
      buildShareLink(
        { kind: 'sticker_pack', packId: 'pk1', packName: 'Vibes', shareCode: 'sh_123' },
        gatewayConfig
      )
    ).toBe('https://demo-tunnel.trycloudflare.com/stickers/pack/sh_123');
  });

  it('formats in-app chat share messages cleanly with optional note and canonical link', () => {
    const url = 'https://demo-tunnel.trycloudflare.com/reels/r42';
    const msg = buildInAppChatMessage(
      { kind: 'reel', id: 'r42', authorUsername: 'mahesh', previewText: 'Dark 🌒' },
      url,
      'Check this out!'
    );
    expect(msg).toContain('Check this out!');
    expect(msg).toContain('Watch @mahesh\'s Reel: "Dark 🌒"');
    expect(msg).toContain(url);
  });

  it('builds structured external share payloads always containing proper URLs rather than raw invite codes', () => {
    const serverPayload = buildExternalSharePayload(
      { kind: 'space_invite', spaceName: 'Kahnshh', code: 'XYZ99' },
      'https://demo-tunnel.trycloudflare.com/join/XYZ99'
    );
    expect(serverPayload.title).toBe('Join Kahnshh on Nebron');
    expect(serverPayload.url).toBe('https://demo-tunnel.trycloudflare.com/join/XYZ99');
    expect(serverPayload.message).toContain('https://demo-tunnel.trycloudflare.com/join/XYZ99');

    const reelPayload = buildExternalSharePayload(
      { kind: 'reel', id: 'r1', authorUsername: 'mahesh', previewText: 'Hlo' },
      'https://demo-tunnel.trycloudflare.com/reels/r1'
    );
    expect(reelPayload.url).toBe('https://demo-tunnel.trycloudflare.com/reels/r1');
    expect(reelPayload.message).toContain('https://demo-tunnel.trycloudflare.com/reels/r1');
  });

  it('parses Nebron share URLs back into in-app navigation targets', () => {
    expect(parseNebronLink('https://demo-tunnel.trycloudflare.com/reels/reel99')).toEqual({
      kind: 'reel',
      id: 'reel99',
      route: '/reels/reel99',
      label: 'Nebron Reel',
      cta: 'Watch Reel',
      url: 'https://demo-tunnel.trycloudflare.com/reels/reel99',
    });
    expect(parseNebronLink('https://demo-tunnel.trycloudflare.com/posts/post55')).toMatchObject({
      kind: 'post',
      route: '/posts/post55',
    });
    expect(parseNebronLink('https://demo-tunnel.trycloudflare.com/join/CODE7')).toMatchObject({
      kind: 'space_invite',
      route: '/join/CODE7',
    });
    expect(
      parseNebronLink('https://demo-tunnel.trycloudflare.com/spaces/join/CODE8')
    ).toMatchObject({
      kind: 'space_invite',
      route: '/join/CODE8',
    });
    expect(parseNebronLink('https://demo-tunnel.trycloudflare.com/u/user42')).toMatchObject({
      kind: 'profile',
      route: '/users/user42',
    });
    expect(parseNebronLink('https://demo-tunnel.trycloudflare.com/live/s12')).toMatchObject({
      kind: 'live',
      route: '/live',
    });
    expect(
      parseNebronLink('https://demo-tunnel.trycloudflare.com/stickers/pack/sh_123')
    ).toMatchObject({
      kind: 'sticker_pack',
      id: 'sh_123',
      route: '/stickers/pack/sh_123',
    });
    expect(parseNebronLink('https://google.com/search?q=nebron')).toBeNull();
  });
});
