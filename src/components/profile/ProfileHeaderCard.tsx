import * as React from 'react';
import { Image, Linking, Pressable, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { format, parseISO } from 'date-fns';
import {
  BadgeCheck,
  BarChart3,
  Calendar,
  Flag,
  Globe,
  Link2,
  MapPin,
  MessageSquare,
  Plus,
  Sparkles,
} from 'lucide-react-native';
import { Avatar } from '@/components/ui/Avatar';
import { Button } from '@/components/ui/Button';
import { PresenceStatusIcon } from '@/components/ui/PresenceStatusIcon';
import { useChatPrefsStore } from '@/stores/chat-store';
import { LightboxModal } from '@/components/feed/LightboxModal';
import { ReportPostModal } from '@/components/feed/ReportPostModal';
import { StoryComposerModal } from '@/components/feed/StoryComposerModal';
import { StoryViewerModal } from '@/components/feed/StoryViewerModal';
import { FollowListModal } from '@/components/profile/FollowListModal';
import { exploreApi } from '@/lib/explore-api';
import { locationApi } from '@/lib/location-api';
import { storiesApi } from '@/lib/stories-api';
import type { UserProfile } from '@/types';

export function ProfileHeaderCard({
  profile,
  isOwnProfile,
  creatorEligible = false,
  fallbackPostCount = 0,
  followLabel = 'Follow',
  followDisabled = false,
  isFollowing = false,
  hasPendingRequest = false,
  messageDisabled = false,
  onPressFollow,
  onPressMessage,
  onSelectTab,
}: {
  profile: UserProfile;
  isOwnProfile: boolean;
  creatorEligible?: boolean;
  fallbackPostCount?: number;
  followLabel?: string;
  followDisabled?: boolean;
  isFollowing?: boolean;
  hasPendingRequest?: boolean;
  messageDisabled?: boolean;
  onPressFollow?: () => void;
  onPressMessage?: () => void;
  onSelectTab?: (tab: 'posts' | 'reels') => void;
}) {
  const router = useRouter();
  const queryClient = useQueryClient();

  const [bioExpanded, setBioExpanded] = React.useState(false);
  const [followModalKind, setFollowModalKind] = React.useState<'followers' | 'following' | null>(null);
  const [lightboxUri, setLightboxUri] = React.useState<string | null>(null);
  const myPresenceState = useChatPrefsStore((s) => s.myPresenceState);
  const peerPresenceState = useChatPrefsStore(
    (s) => s.presenceStatesByUser[profile.userId]
  );
  const effectivePresence = isOwnProfile
    ? myPresenceState
    : (peerPresenceState ?? profile.presence ?? 'offline');
  const [storyViewerOpen, setStoryViewerOpen] = React.useState(false);
  const [storyComposerOpen, setStoryComposerOpen] = React.useState(false);
  const [reportUserOpen, setReportUserOpen] = React.useState(false);

  const statsQuery = useQuery({
    queryKey: ['user-stats', isOwnProfile ? 'me' : profile.userId],
    queryFn: () =>
      isOwnProfile ? exploreApi.getMyStats() : exploreApi.getUserStats(profile.userId),
    enabled: Boolean(profile.userId),
    staleTime: 30_000,
  });

  const locationQuery = useQuery({
    queryKey: ['profile-location', profile.userId],
    queryFn: () => locationApi.getProfileLocation(profile.userId),
    enabled: Boolean(profile.userId),
    staleTime: 60_000,
  });

  const userStoriesQuery = useQuery({
    queryKey: ['user-stories', profile.userId],
    queryFn: () => storiesApi.getUserStories(profile.userId),
    enabled: Boolean(profile.userId),
  });

  const stats = statsQuery.data;
  const userStoryGroup = userStoriesQuery.data;
  const hasActiveStories = Boolean(userStoryGroup && userStoryGroup.stories.length > 0);
  const placeLabel = locationQuery.data
    ? [locationQuery.data.city, locationQuery.data.country].filter(Boolean).join(', ')
    : '';

  const safeLinkHref = React.useMemo(() => {
    const raw = profile.link?.trim();
    if (!raw) return null;
    if (/^https?:\/\//i.test(raw)) return raw;
    if (raw.includes('.') && !raw.includes(' ')) return `https://${raw}`;
    return null;
  }, [profile.link]);

  const joinedLabel = React.useMemo(() => {
    try {
      return format(parseISO(profile.createdAt), 'MMMM yyyy');
    } catch {
      return 'Recently';
    }
  }, [profile.createdAt]);

  const bornLabel = React.useMemo(() => {
    if (!profile.dateOfBirth) return null;
    try {
      return format(parseISO(profile.dateOfBirth), 'MMM d');
    } catch {
      return null;
    }
  }, [profile.dateOfBirth]);

  const isLongBio = Boolean(
    profile.bio && (profile.bio.length > 110 || profile.bio.split('\n').length > 2)
  );

  return (
    <View>
      {/* Banner */}
      <Pressable
        disabled={!profile.bannerUrl}
        onPress={() => {
          if (profile.bannerUrl) setLightboxUri(profile.bannerUrl);
        }}
        className="h-32 bg-zinc-200 dark:bg-zinc-900"
      >
        {profile.bannerUrl ? (
          <Image source={{ uri: profile.bannerUrl }} className="w-full h-full" resizeMode="cover" />
        ) : null}
      </Pressable>

      {/* Avatar Row + Action Controls */}
      <View className="px-4 pb-4 bg-white dark:bg-zinc-950 border-b border-zinc-200 dark:border-zinc-800">
        <View className="flex-row items-end justify-between -mt-10 mb-3">
          <Pressable
            onPress={() => {
              if (hasActiveStories) {
                setStoryViewerOpen(true);
              } else if (profile.avatarUrl) {
                setLightboxUri(profile.avatarUrl);
              }
            }}
            className={`rounded-full p-1 bg-white dark:bg-zinc-950 ${
              hasActiveStories
                ? userStoryGroup?.hasUnviewed
                  ? 'border-[3px] border-emerald-500'
                  : 'border-[3px] border-zinc-400 dark:border-zinc-600'
                : ''
            }`}
          >
            <Avatar uri={profile.avatarUrl} name={profile.name || profile.username} size="xl" />
          </Pressable>

          {isOwnProfile ? (
            <View className="flex-row flex-wrap items-center justify-end gap-1.5 ml-2">
              <Button size="sm" onPress={() => setStoryComposerOpen(true)}>
                <View className="flex-row items-center gap-1">
                  <Plus size={14} color="#71717a" />
                  <Text className="text-xs font-semibold text-white dark:text-zinc-950">Story</Text>
                </View>
              </Button>
              {creatorEligible ? (
                <Button
                  size="sm"
                  variant="secondary"
                  onPress={() => router.push('/analytics' as never)}
                >
                  <View className="flex-row items-center gap-1">
                    <BarChart3 size={14} color="#3b82f6" />
                    <Text className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                      Studio
                    </Text>
                  </View>
                </Button>
              ) : null}
              <Button
                size="sm"
                variant="outline"
                title="Edit"
                onPress={() => router.push('/settings/edit-profile' as never)}
              />
            </View>
          ) : (
            <View className="flex-row items-center gap-2">
              <Button
                size="sm"
                variant="outline"
                disabled={messageDisabled}
                onPress={onPressMessage}
              >
                <MessageSquare size={15} color="#71717a" />
              </Button>
              <Button
                size="sm"
                variant="outline"
                onPress={() => setReportUserOpen(true)}
                accessibilityLabel="Report user"
              >
                <Flag size={14} color="#71717a" />
              </Button>
              <Button
                size="sm"
                variant={isFollowing || hasPendingRequest ? 'secondary' : 'primary'}
                title={followLabel}
                disabled={followDisabled || hasPendingRequest}
                onPress={onPressFollow}
              />
            </View>
          )}
        </View>

        {/* Display Name & @username */}
        <View className="flex-row items-center gap-1.5">
          <Text className="text-xl font-bold text-zinc-900 dark:text-zinc-100">
            {profile.name || profile.username}
          </Text>
          {profile.verified ? <BadgeCheck size={16} color="#3b82f6" /> : null}
          <PresenceStatusIcon state={effectivePresence} size={14} />
        </View>
        <Text className="text-xs font-medium text-zinc-500">@{profile.username}</Text>

        {/* Web-Parity 5-Column Stats Row */}
        <View className="mt-4 flex-row flex-wrap items-center gap-x-5 gap-y-2">
          <Pressable onPress={() => onSelectTab?.('posts')}>
            <Text className="text-sm">
              <Text className="font-bold text-zinc-900 dark:text-zinc-100">
                {stats?.postCount ?? profile.postCount ?? fallbackPostCount}
              </Text>{' '}
              <Text className="text-xs text-zinc-500">Posts</Text>
            </Text>
          </Pressable>

          <Pressable onPress={() => onSelectTab?.('reels')}>
            <Text className="text-sm">
              <Text className="font-bold text-zinc-900 dark:text-zinc-100">
                {stats?.reelCount ?? 0}
              </Text>{' '}
              <Text className="text-xs text-zinc-500">Reels</Text>
            </Text>
          </Pressable>

          <Pressable onPress={() => setFollowModalKind('followers')}>
            <Text className="text-sm">
              <Text className="font-bold text-zinc-900 dark:text-zinc-100">
                {profile.followerCount ?? stats?.followerCount ?? 0}
              </Text>{' '}
              <Text className="text-xs text-zinc-500">Followers</Text>
            </Text>
          </Pressable>

          <Pressable onPress={() => setFollowModalKind('following')}>
            <Text className="text-sm">
              <Text className="font-bold text-zinc-900 dark:text-zinc-100">
                {stats?.followingCount ?? profile.followingCount ?? 0}
              </Text>{' '}
              <Text className="text-xs text-zinc-500">Following</Text>
            </Text>
          </Pressable>

          <View>
            <Text className="text-sm">
              <Text className="font-bold text-zinc-900 dark:text-zinc-100">
                {stats?.totalLikesReceived ?? 0}
              </Text>{' '}
              <Text className="text-xs text-zinc-500">Likes</Text>
            </Text>
          </View>
        </View>

        {/* Expandable Bio */}
        {profile.bio ? (
          <View className="mt-3">
            <Text
              numberOfLines={!bioExpanded && isLongBio ? 2 : undefined}
              className="text-sm text-zinc-800 dark:text-zinc-200 leading-5"
            >
              {profile.bio}
            </Text>
            {isLongBio ? (
              <Pressable onPress={() => setBioExpanded((v) => !v)} className="mt-0.5 self-start">
                <Text className="text-xs font-semibold text-zinc-500">
                  {bioExpanded ? 'less' : 'more'}
                </Text>
              </Pressable>
            ) : null}
          </View>
        ) : null}

        {/* Metadata Badges Row */}
        <View className="mt-3 flex-row flex-wrap items-center gap-x-4 gap-y-1.5">
          {placeLabel ? (
            <View className="flex-row items-center gap-1">
              <MapPin size={13} color="#3b82f6" />
              <Text className="text-xs text-zinc-500">{placeLabel}</Text>
            </View>
          ) : null}

          {safeLinkHref ? (
            <Pressable
              onPress={() => {
                void Linking.openURL(safeLinkHref).catch(() => undefined);
              }}
              className="flex-row items-center gap-1"
            >
              <Link2 size={13} color="#3b82f6" />
              <Text className="text-xs font-medium text-blue-500" numberOfLines={1}>
                {safeLinkHref.replace(/^https?:\/\//i, '').replace(/\/$/, '')}
              </Text>
            </Pressable>
          ) : null}

          <View className="flex-row items-center gap-1">
            <Calendar size={13} color="#71717a" />
            <Text className="text-xs text-zinc-500">Joined {joinedLabel}</Text>
          </View>

          {bornLabel ? (
            <View className="flex-row items-center gap-1">
              <Sparkles size={13} color="#71717a" />
              <Text className="text-xs text-zinc-500">Born {bornLabel}</Text>
            </View>
          ) : null}

          {profile.language ? (
            <View className="flex-row items-center gap-1">
              <Globe size={13} color="#71717a" />
              <Text className="text-xs text-zinc-500 uppercase">{profile.language}</Text>
            </View>
          ) : null}
        </View>
      </View>

      <FollowListModal
        userId={profile.userId}
        kind={followModalKind}
        onClose={() => setFollowModalKind(null)}
      />

      <LightboxModal uri={lightboxUri} onClose={() => setLightboxUri(null)} />

      <StoryViewerModal
        groups={userStoryGroup ? [userStoryGroup] : []}
        initialGroupIndex={storyViewerOpen && hasActiveStories ? 0 : null}
        onClose={() => setStoryViewerOpen(false)}
      />

      <StoryComposerModal
        visible={storyComposerOpen}
        onClose={() => setStoryComposerOpen(false)}
        onCreated={() => {
          void queryClient.invalidateQueries({ queryKey: ['user-stories', profile.userId] });
          void queryClient.invalidateQueries({ queryKey: ['stories'] });
        }}
      />

      <ReportPostModal
        targetType="user"
        targetId={reportUserOpen ? profile.userId : null}
        title={`Report @${profile.username}`}
        onClose={() => setReportUserOpen(false)}
      />
    </View>
  );
}
