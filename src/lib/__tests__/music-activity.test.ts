import { describe, expect, it } from 'vitest';
import { coverUrl, musicClock, trackTime, type MusicTrack } from '../music-activity';

const song: MusicTrack = {
  kind: 'zenuxs', id: 'test-track1', artist: 'Test', title: 'Fixture',
  sampledAt: 100000, progressMs: 10000, durationMs: 120000,
};

describe('music activity', () => {
  it('advances between samples and follows seeks', () => {
    expect(trackTime(song, 120000)).toEqual({ elapsed: 30000, left: 90000, percent: 25 });
    expect(trackTime({ ...song, sampledAt: 120000, progressMs: 0 }, 121000)?.elapsed).toBe(1000);
    expect(trackTime(song, 99000)?.elapsed).toBe(10000);
  });

  it('hides stale, ended and invalid samples', () => {
    expect(trackTime(song, 175001)).toBeNull();
    expect(trackTime({ ...song, kind: 'spotify' }, 145001)).toBeNull();
    expect(trackTime({ ...song, durationMs: 11000 }, 101000)).toBeNull();
    expect(trackTime({ ...song, durationMs: NaN }, 100000)).toBeNull();
  });

  it('uses trusted artwork hosts', () => {
    expect(coverUrl(song)).toBe('https://i.ytimg.com/vi/test-track1/mqdefault.jpg');
    expect(coverUrl({ ...song, kind: 'spotify', artwork: 'https://example.org/test' })).toBeUndefined();
  });

  it('formats minutes and long tracks', () => {
    expect(musicClock(65000)).toBe('1:05');
    expect(musicClock(3601000)).toBe('1:00:01');
  });
});
