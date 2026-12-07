import * as React from 'react';
import { ActivityIndicator, Image, Pressable, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { Film, MapPin, Play } from 'lucide-react-native';
import { Button } from '@/components/ui/Button';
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
    <View className="flex-row flex-wrap px-3 pt-3 gap-2">
      {reels.map((item) => (
        <Pressable
          key={item.id}
          onPress={() => onPressReel(item)}
          className="w-[48.5%] aspect-[9/14] rounded-2xl overflow-hidden border border-zinc-200 dark:border-zinc-800 bg-zinc-900 relative"
        >
          {item.thumbnailUrl ? (
            <Image source={{ uri: item.thumbnailUrl }} className="w-full h-full" resizeMode="cover" />
          ) : (
            <View className="flex-1 items-center justify-center bg-zinc-800">
              <Film size={26} color="#a1a1aa" />
            </View>
          )}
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

  return (
    <View className="px-4 py-4 gap-4">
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
