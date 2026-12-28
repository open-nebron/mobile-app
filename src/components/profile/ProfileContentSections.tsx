import * as React from 'react';
import { ActivityIndicator, Image, Linking, Pressable, Text, useWindowDimensions, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { BadgeCheck, ExternalLink, Film, Link2, MapPin, Play } from 'lucide-react-native';
import { Button } from '@/components/ui/Button';
import { ReelThumbnailPreview } from '@/components/reels/ReelThumbnailPreview';
import { formatSocialCount, SOCIAL_PROVIDER_META } from '@/lib/connections-api';
import { locationApi } from '@/lib/location-api';
import type { ReelItem, UserProfile } from '@/types';

export function ProfileReelsGrid({
  reels,
  isLoading,
  onPressReel,
}: {
  reels: ReelItem[];
  isLoading: boolean;
  onPressReel: (reel: ReelItem) => void;
}) {
  const { width: screenWidth } = useWindowDimensions();
  const horizontalPadding = 12; // px-3 each side
  const gap = 8; // gap-2
  const cardWidth = Math.max(120, Math.floor((screenWidth - horizontalPadding * 2 - gap) / 2));
  const cardHeight = Math.round(cardWidth * (14 / 9));

  if (isLoading) {
    return (
      <View className="py-12 items-center">
        <ActivityIndicator />
      </View>
    );
  }

  if (reels.length === 0) {
    return <Text className="py-12 text-center text-xs text-zinc-500">No reels yet.</Text>;
  }

  return (
    <View
      style={{
        flexDirection: 'row',
        flexWrap: 'wrap',
        paddingHorizontal: horizontalPadding,
        paddingTop: 12,
        paddingBottom: 24,
        gap,
      }}
    >
      {reels.map((item) => (
        <Pressable
          key={item.id}
          onPress={() => onPressReel(item)}
          style={{ width: cardWidth, height: cardHeight }}
          className="rounded-2xl overflow-hidden border border-zinc-200 dark:border-zinc-800 bg-zinc-900 relative"
        >
          <ReelThumbnailPreview thumbnailUrl={item.thumbnailUrl} videoUrl={item.videoUrl} />
          <View className="absolute bottom-0 left-0 right-0 bg-black/65 px-2.5 py-2 gap-1">
            <Text className="text-xs font-medium text-white" numberOfLines={2}>
              {item.caption || 'Untitled Reel'}
            </Text>
            <View className="flex-row items-center gap-1">
              <Play size={11} color="#ffffff" fill="#ffffff" />
              <Text className="text-[10px] text-white/85">
                {item.viewCount} · {item.likeCount} likes
              </Text>
            </View>
          </View>
        </Pressable>
      ))}
    </View>
  );
}

export function ProfileAboutSection({
  profile,
  isOwnProfile,
}: {
  profile: UserProfile;
  isOwnProfile: boolean;
}) {
  const router = useRouter();
  const locationQuery = useQuery({
    queryKey: ['profile-location', profile.userId],
    queryFn: () => locationApi.getProfileLocation(profile.userId),
    enabled: Boolean(profile.userId),
  });

  const loc = locationQuery.data;
  const aboutText = profile.about || profile.bio;
  const connected = profile.connectedAccounts ?? [];

  return (
    <View className="px-4 py-4 gap-4">
      {connected.length > 0 ? (
        <View className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 gap-2.5">
          <View className="flex-row items-center gap-2">
            <Link2 size={16} color="#38bdf8" />
            <Text className="text-sm font-bold text-zinc-900 dark:text-zinc-100">Connections</Text>
          </View>
          <View className="flex-row flex-wrap gap-2">
            {connected.map((acc) => {
              const meta = SOCIAL_PROVIDER_META[acc.provider];
              const count = formatSocialCount(acc.count);
              const handle = acc.username.startsWith('@') ? acc.username : `@${acc.username}`;
              return (
                <Pressable
                  key={`${acc.provider}-${acc.externalId}`}
                  onPress={() => {
                    if (acc.profileUrl && /^https?:\/\//i.test(acc.profileUrl)) {
                      void Linking.openURL(acc.profileUrl);
                    }
                  }}
                  className="flex-row items-center gap-1.5 rounded-full border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800/70 px-3 py-1.5"
                >
                  <View style={{ backgroundColor: meta.accent }} className="w-2 h-2 rounded-full" />
                  <Text className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                    {meta.label}: {handle}
                  </Text>
                  {acc.verified ? <BadgeCheck size={13} color="#38bdf8" /> : null}
                  {count ? (
                    <Text className="text-[11px] font-mono text-zinc-500">
                      {count}
                    </Text>
                  ) : null}
                  {acc.profileUrl ? <ExternalLink size={11} color="#a1a1aa" /> : null}
                </Pressable>
              );
            })}
          </View>
        </View>
      ) : null}
      {loc ? (
        <View className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 gap-2">
          <View className="flex-row items-center gap-2">
            <MapPin size={16} color="#3b82f6" />
            <Text className="text-sm font-bold text-zinc-900 dark:text-zinc-100">Location</Text>
          </View>
          <Text className="text-sm text-zinc-700 dark:text-zinc-300">
            {[loc.city, loc.country].filter(Boolean).join(', ') || 'Shared coordinates'}
          </Text>
          <Text className="text-xs text-zinc-500">
            {loc.lat.toFixed(3)}, {loc.lng.toFixed(3)}
          </Text>
        </View>
      ) : null}

      <View className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 gap-2">
        <Text className="text-sm font-bold text-zinc-900 dark:text-zinc-100">About</Text>
        {aboutText ? (
          <Text className="text-sm text-zinc-700 dark:text-zinc-300 leading-5">{aboutText}</Text>
        ) : isOwnProfile ? (
          <View className="py-4 items-center gap-3">
            <Text className="text-xs text-zinc-500 text-center">
              No bio or about section written yet.
            </Text>
            <Button
              size="sm"
              variant="outline"
              title="Add details to your profile"
              onPress={() => router.push('/settings/edit-profile' as never)}
            />
          </View>
        ) : (
          <Text className="text-xs text-zinc-500">No bio or about section provided.</Text>
        )}
      </View>
    </View>
  );
}
