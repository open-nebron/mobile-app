import { describe, expect, it, vi, beforeEach } from 'vitest';
import {
  MAX_STICKER_BYTES,
  resolveStickerMime,
  sanitizeStickerName,
  stickersApi,
} from '@/lib/stickers-api';

describe('stickersApi helpers', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('sanitizes sticker names to 1-30 lowercase alphanumeric chars', () => {
    expect(sanitizeStickerName('Hello_World-123!')).toBe('helloworld123');
    expect(sanitizeStickerName('a'.repeat(40))).toHaveLength(30);
    expect(sanitizeStickerName('___')).toBe('');
  });

  it('accepts WebP, GIF, APNG, and PNG and rejects JPEG', () => {
    expect(resolveStickerMime({ uri: 'file:///a.png', mimeType: 'image/png' })).toBe('image/png');
    expect(resolveStickerMime({ uri: 'file:///a.webp', mimeType: 'image/webp' })).toBe('image/webp');
    expect(resolveStickerMime({ uri: 'file:///a.gif', mimeType: 'image/gif' })).toBe('image/gif');
    expect(resolveStickerMime({ uri: 'file:///a.apng' })).toBe('image/apng');
    expect(() =>
      resolveStickerMime({ uri: 'file:///photo.jpg', mimeType: 'image/jpeg' })
    ).toThrow(/PNG, WebP, GIF, or APNG/i);
  });

  it('rejects oversized sticker files before requesting an upload slot', async () => {
    await expect(
      stickersApi.uploadSticker('pack-1', {
        name: 'big',
        asset: {
          uri: 'file:///big.png',
          mimeType: 'image/png',
          fileSize: MAX_STICKER_BYTES + 1,
        },
        width: 512,
        height: 512,
      })
    ).rejects.toThrow(/1 MB/i);
  });
});
