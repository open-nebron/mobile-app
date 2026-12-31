import { memo, useEffect, useState } from 'react';
import { AppState, Linking, Pressable, ScrollView, Text, View, useWindowDimensions } from 'react-native';
import { Image } from 'expo-image';
import { useIsFocused, useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { ArrowUpRight, AudioLines, Music2 } from 'lucide-react-native';
import { apiRequest } from '@/lib/api-client';
import { profileApi } from '@/lib/profile-api';
import { coverUrl, musicClock, trackTime, type MusicTrack } from '@/lib/music-activity';
import { useAppTheme } from '@/lib/theme';
import { useAuthStore } from '@/stores/auth-store';

type Listener = { username?: string; track: MusicTrack };

async function loadMusic(userId?: string): Promise<Listener[]> {
  if (userId === undefined) {
    const feed = await apiRequest<{ listeners: Listener[] }>('core', '/me/activity/following-music');
    return feed.listeners;
  }
  const profile = await apiRequest<{ items: (MusicTrack | { kind: 'desktop' | 'steam' })[] }>(
    'core', '/users/' + encodeURIComponent(userId) + '/activity'
  );
  return profile.items
    .filter((item): item is MusicTrack => item.kind === 'zenuxs' || item.kind === 'spotify')
    .map(track => ({ track }));
}

function Cover({ track }: { track: MusicTrack }) {
  const { palette } = useAppTheme();
  const [failed, setFailed] = useState<string>();
  const uri = coverUrl(track);
  return (
    <View style={{ width: 60, height: 60, borderRadius: 12, overflow: 'hidden',
      alignItems: 'center', justifyContent: 'center', backgroundColor: palette.surfaceContainerHigh }}>
      {uri && uri !== failed ? (
        <Image source={{ uri }} style={{ width: 60, height: 60 }} contentFit="cover"
          recyclingKey={uri} onError={() => setFailed(uri)} />
      ) : <Music2 size={24} color={palette.onSurfaceVariant} />}
    </View>
  );
}

function TrackCard({ username, track, time }: Listener & { time: NonNullable<ReturnType<typeof trackTime>> }) {
  const { palette } = useAppTheme();
  const router = useRouter();
  const service = track.kind === 'zenuxs' ? 'Zenuxs Music' : 'Spotify';
  const url = (track.kind === 'zenuxs' ? 'https://music.zenuxs.in/track/' : 'https://open.spotify.com/track/')
    + encodeURIComponent(track.id);
  const [error, setError] = useState(false);
  const muted = palette.onSurfaceVariant;
  return (
    <View style={{ padding: 12, gap: 8, borderRadius: 18, backgroundColor: palette.surfaceContainerLow }}>
      {username ? (
        <Pressable hitSlop={5} accessibilityRole="link" onPress={async () => {
          try {
            const profile = await profileApi.getPublicProfile(username);
            router.push(('/users/' + profile.userId) as never);
          } catch { setError(true); }
        }}>
          <Text numberOfLines={1} style={{ color: palette.onSurface, fontSize: 13, fontWeight: '600' }}>@{username}</Text>
        </Pressable>
      ) : (
        <Text style={{ color: muted, fontSize: 12 }}>Listening on {service}</Text>
      )}
      <Pressable accessibilityRole="link" accessibilityLabel={'Open ' + track.title + ' by ' + track.artist + ' on ' + service}
        onPress={() => Linking.openURL(url).catch(() => setError(true))}
        style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
        <Cover track={track} />
        <View style={{ flex: 1, gap: 3 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
            <Text numberOfLines={1} style={{ flex: 1, fontWeight: '700', color: palette.onSurface }}>{track.title}</Text>
            <ArrowUpRight size={15} color={muted} />
          </View>
          <Text numberOfLines={1} style={{ color: muted, fontSize: 12 }}>{track.artist}</Text>
          <View style={{ marginTop: 4, backgroundColor: palette.outlineVariant, height: 3, borderRadius: 2 }}>
            <View style={{ width: (time.percent + '%') as `${number}%`, backgroundColor: palette.onSurface, height: 3, borderRadius: 2 }} />
          </View>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <Text style={{ color: muted, fontSize: 11, fontVariant: ['tabular-nums'] }}>{musicClock(time.elapsed)}</Text>
            <Text style={{ color: muted, fontSize: 11, fontVariant: ['tabular-nums'] }}>{musicClock(Math.ceil(time.left / 1000) * 1000)} left</Text>
          </View>
        </View>
      </Pressable>
      {error && <Text style={{ color: muted }}>Couldn’t open link. Try again.</Text>}
    </View>
  );
}

export const ListeningNow = memo(function ListeningNow({ userId }: { userId?: string }) {
  const viewer = useAuthStore(s => s.user?.userId);
  const focused = useIsFocused();
  const { palette } = useAppTheme();
  const { width } = useWindowDimensions();
  const [foreground, setForeground] = useState(AppState.currentState === 'active');
  useEffect(() => {
    const sub = AppState.addEventListener('change', state => setForeground(state === 'active'));
    return () => sub.remove();
  }, []);
  const active = Boolean(viewer && focused && foreground && userId !== '');
  const { data, isError } = useQuery({
    queryKey: ['listening-now', viewer, userId],
    queryFn: () => loadMusic(userId),
    enabled: active, refetchInterval: 5000, gcTime: 15000, retry: false,
  });
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (!active || !data?.length) return;
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [active, data?.length]);
  if (!viewer || isError || !data?.length) return null;
  const cards = data.flatMap(row => {
    const time = trackTime(row.track, now);
    return time ? [<TrackCard key={row.username || row.track.kind} {...row} time={time} />] : [];
  });
  if (!cards.length) return null;
  if (userId) return <View style={{ marginTop: 12, gap: 8 }}>{cards}</View>;
  return (
    <View style={{ gap: 10 }}>
      <View style={{ flexDirection: 'row', gap: 7, alignItems: 'center', paddingHorizontal: 16 }}>
        <AudioLines size={17} color={palette.onSurface} />
        <Text style={{ color: palette.onSurface, fontWeight: '700', fontSize: 15 }}>Listening now</Text>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10, paddingHorizontal: 16 }}>
        {cards.map(card => <View key={card.key} style={{ width: cards.length === 1 ? width - 32 : Math.min(340, width - 54) }}>{card}</View>)}
      </ScrollView>
    </View>
  );
});
