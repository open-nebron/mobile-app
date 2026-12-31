export type MusicTrack = {
  kind: 'zenuxs' | 'spotify';
  id: string;
  title: string;
  artist: string;
  artwork?: string;
  sampledAt: number;
  durationMs: number;
  progressMs: number;
};

export function trackTime(track: MusicTrack, now: number) {
  const age = Math.max(0, now - track.sampledAt);
  const elapsed = track.progressMs + age;
  if (!Number.isFinite(elapsed) || !Number.isFinite(track.durationMs) ||
      elapsed < 0 || elapsed >= track.durationMs ||
      age > (track.kind === 'zenuxs' ? 75000 : 45000)) return null;
  return { elapsed, left: track.durationMs - elapsed, percent: 100 * elapsed / track.durationMs };
}

export function musicClock(ms: number) {
  const seconds = Math.floor(ms / 1000);
  const minutes = Math.floor(seconds / 60);
  const pad = (n: number) => String(n).padStart(2, '0');
  const hours = Math.floor(minutes / 60);
  return (hours ? hours + ':' + pad(minutes % 60) : minutes) + ':' + pad(seconds % 60);
}

export function coverUrl(track: MusicTrack) {
  if (track.kind === 'zenuxs') return 'https://i.ytimg.com/vi/' + encodeURIComponent(track.id) + '/mqdefault.jpg';
  return track.artwork?.startsWith('https://i.scdn.co/') ? track.artwork : undefined;
}
