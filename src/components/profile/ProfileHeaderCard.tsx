import { ListeningNow } from '@/components/ListeningNow';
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
import { CrystelModal } from '@/components/profile/CrystelModal';
import { CrystalBadge } from '@/components/profile/CrystalBadge';
import { exploreApi } from '@/lib/explore-api';
import { formatSocialCount, SOCIAL_PROVIDER_META } from '@/lib/connections-api';
import { locationApi } from '@/lib/location-api';
import { storiesApi } from '@/lib/stories-api';
import { useAppTheme } from '@/lib/theme';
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
  onSelectLikes,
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
  onSelectLikes?: () => void;
}) {
  const { palette, shared } = useAppTheme();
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
  const [crystelOpen, setCrystelOpen] = React.useState(false);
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
  const planTier: 'free' | 'crystel_lite' | 'crystel' =
    profile.premiumPlan === 'crystel' || profile.premiumPlan === 'crystel_lite'
      ? profile.premiumPlan
      : 'free';
  const isCrystel = planTier === 'crystel';
  const isLite = planTier === 'crystel_lite';

  return (
    <View
      style={
        isCrystel
          ? { backgroundColor: '#10091c', borderBottomWidth: 2, borderBottomColor: '#a855f7' }
          : isLite
          ? { backgroundColor: '#091420', borderBottomWidth: 2, borderBottomColor: '#38bdf8' }
          : undefined
      }
      className={isCrystel || isLite ? '' : 'bg-light-surface dark:bg-dark-surface'}
    >
      {/* Banner */}
      <Pressable
        disabled={!profile.bannerUrl}
        onPress={() => {
          if (profile.bannerUrl) setLightboxUri(profile.bannerUrl);
        }}
        style={
          !profile.bannerUrl && isCrystel
            ? { backgroundColor: '#241042' }
            : !profile.bannerUrl && isLite
            ? { backgroundColor: '#0c2d48' }
            : undefined
        }
        className="h-32 bg-light-surface-container dark:bg-dark-surface-container relative overflow-hidden"
      >
        {profile.bannerUrl ? (
          <Image source={{ uri: profile.bannerUrl }} className="w-full h-full" resizeMode="cover" />
        ) : null}
      </Pressable>

      {/* Avatar Row + Action Controls */}
      <View
        style={
          isCrystel
            ? { backgroundColor: '#10091c' }
            : isLite
            ? { backgroundColor: '#091420' }
            : undefined
        }
        className="px-4 pb-2 bg-light-surface dark:bg-dark-surface"
      >
        <View className="flex-row items-end justify-between -mt-10 mb-3">
          <Pressable
            onPress={() => {
              if (hasActiveStories) {
                setStoryViewerOpen(true);
              } else if (profile.avatarUrl) {
                setLightboxUri(profile.avatarUrl);
              }
            }}
            style={
              hasActiveStories
                ? {
                    borderWidth: 3,
                    borderColor: userStoryGroup?.hasUnviewed
                      ? shared.storyUnviewed
                      : shared.storyViewed,
                  }
                : isCrystel
                ? { borderWidth: 3, borderColor: '#c084fc' }
                : isLite
                ? { borderWidth: 3, borderColor: '#38bdf8' }
                : undefined
            }
            className="rounded-full p-0.5 bg-light-surface dark:bg-dark-surface relative"
          >
            <Avatar uri={profile.avatarUrl} name={profile.name || profile.username} size="xl" />
            {effectivePresence === 'active' ? (
              <View
                style={{ backgroundColor: shared.storyUnviewed }}
                className="absolute bottom-1 right-1 w-3.5 h-3.5 rounded-full border-2 border-light-surface dark:border-dark-surface"
              />
            ) : null}
          </Pressable>

          {isOwnProfile ? (
            <View className="flex-row flex-wrap items-center justify-end gap-1.5 ml-2 pb-1">
              <Pressable
                onPress={() => setStoryComposerOpen(true)}
                className="px-3 py-1.5 rounded-full bg-light-primary dark:bg-dark-primary flex-row items-center gap-1 active:opacity-85"
              >
                <Plus size={14} color={palette.onPrimary} />
                <Text className="text-xs font-semibold text-light-on-primary dark:text-dark-on-primary">
                  Story
                </Text>
              </Pressable>
              <Pressable
                onPress={() => setCrystelOpen(true)}
                style={{
                  borderColor: isCrystel
                    ? 'rgba(192,132,252,0.55)'
                    : isLite
                    ? 'rgba(56,189,248,0.5)'
                    : 'rgba(113,113,122,0.45)',
                  borderWidth: 1,
                  backgroundColor: isCrystel
                    ? 'rgba(168,85,247,0.2)'
                    : isLite
                    ? 'rgba(56,189,248,0.16)'
                    : 'rgba(39,39,42,0.5)',
                }}
                className="px-3 py-1.5 rounded-full flex-row items-center gap-1.5 active:opacity-85"
              >
                <CrystalBadge plan={planTier} size={14} showEmpty />
                <Text
                  style={{
                    color: isCrystel ? '#e9d5ff' : isLite ? '#bae6fd' : '#e4e4e7',
                  }}
                  className="text-xs font-semibold"
                >
                  {isCrystel ? 'Crystel' : isLite ? 'Lite' : 'Crystel'}
                </Text>
              </Pressable>
              {creatorEligible ? (
                <Pressable
                  onPress={() => router.push('/analytics' as never)}
                  className="px-3 py-1.5 rounded-full bg-light-surface-container-low dark:bg-dark-surface-container-low flex-row items-center gap-1 active:opacity-85"
                >
                  <BarChart3 size={14} color={shared.storyUnviewed} />
                  <Text className="text-xs font-semibold text-light-on-surface dark:text-dark-on-surface">
                    Studio
                  </Text>
                </Pressable>
              ) : null}
              <Pressable
                onPress={() => router.push('/settings/edit-profile' as never)}
                className="px-3 py-1.5 rounded-full bg-light-surface-container-low dark:bg-dark-surface-container-low active:opacity-85"
              >
                <Text className="text-xs font-semibold text-light-on-surface dark:text-dark-on-surface">
                  Edit
                </Text>
              </Pressable>
            </View>
          ) : (
            <View className="flex-row items-center gap-1.5 pb-1">
              <Pressable
                disabled={messageDisabled}
                onPress={onPressMessage}
                className="px-3 py-1.5 rounded-full bg-light-surface-container-low dark:bg-dark-surface-container-low flex-row items-center gap-1 active:opacity-80"
                accessibilityLabel={`Message ${profile.name || profile.username}`}
              >
                <MessageSquare size={14} color={palette.onSurface} />
                <Text className="text-xs font-semibold text-light-on-surface dark:text-dark-on-surface">
                  Message
                </Text>
              </Pressable>
              <Pressable
                onPress={() => setReportUserOpen(true)}
                className="w-8 h-8 rounded-full bg-light-surface-container-low dark:bg-dark-surface-container-low items-center justify-center active:opacity-80"
                accessibilityLabel="Report user"
              >
                <Flag size={14} color={palette.onSurfaceVariant} />
              </Pressable>
              <Pressable
                disabled={followDisabled || hasPendingRequest}
                onPress={onPressFollow}
                className={`px-4 py-1.5 rounded-full active:opacity-85 ${
                  isFollowing || hasPendingRequest
                    ? 'bg-light-surface-container-high dark:bg-dark-surface-container-high'
                    : 'bg-light-primary dark:bg-dark-primary'
                }`}
              >
                <Text
                  className={`text-xs font-semibold ${
                    isFollowing || hasPendingRequest
                      ? 'text-light-on-surface dark:text-dark-on-surface'
                      : 'text-light-on-primary dark:text-dark-on-primary'
                  }`}
                >
                  {followLabel}
                </Text>
              </Pressable>
            </View>
          )}
        </View>

        {/* Display Name & @username */}
        <View className="flex-row flex-wrap items-center gap-1.5">
          <Text className="text-xl font-bold text-light-on-surface dark:text-dark-on-surface">
            {profile.name || profile.username}
          </Text>
          {profile.verified ? <BadgeCheck size={16} color={shared.infoBlue} /> : null}
          <CrystalBadge plan={planTier} size={20} />
          <PresenceStatusIcon state={effectivePresence} size={14} />
        </View>
        <Text className="text-xs font-mono text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
          @{profile.username}
        </Text>

        {/* 5-Column Glass Stats Row */}
        <View className="mt-3.5 flex-row items-center justify-around bg-light-surface-container-low dark:bg-dark-surface-container-low rounded-lg py-2.5 px-2">
          <Pressable onPress={() => onSelectTab?.('posts')} className="items-center flex-1">
            <Text className="text-[15px] font-bold text-light-on-surface dark:text-dark-on-surface">
              {stats?.postCount ?? profile.postCount ?? fallbackPostCount}
            </Text>
            <Text className="text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Posts
            </Text>
          </Pressable>

          <Pressable onPress={() => onSelectTab?.('reels')} className="items-center flex-1">
            <Text className="text-[15px] font-bold text-light-on-surface dark:text-dark-on-surface">
              {stats?.reelCount ?? 0}
            </Text>
            <Text className="text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Reels
            </Text>
          </Pressable>

          <Pressable onPress={() => setFollowModalKind('followers')} className="items-center flex-1">
            <Text className="text-[15px] font-bold text-light-on-surface dark:text-dark-on-surface">
              {profile.followerCount ?? stats?.followerCount ?? 0}
            </Text>
            <Text className="text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Followers
            </Text>
          </Pressable>

          <Pressable onPress={() => setFollowModalKind('following')} className="items-center flex-1">
            <Text className="text-[15px] font-bold text-light-on-surface dark:text-dark-on-surface">
              {stats?.followingCount ?? profile.followingCount ?? 0}
            </Text>
            <Text className="text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Following
            </Text>
          </Pressable>

          <Pressable onPress={() => onSelectLikes?.()} className="items-center flex-1">
            <Text className="text-[15px] font-bold text-light-on-surface dark:text-dark-on-surface">
              {stats?.totalLikesReceived ?? 0}
            </Text>
            <Text className="text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Likes
            </Text>
          </Pressable>
        </View>

        {/* Expandable Bio */}
        {profile.bio ? (
          <View className="mt-3">
            <Text
              numberOfLines={!bioExpanded && isLongBio ? 2 : undefined}
              className="text-sm text-light-on-surface dark:text-dark-on-surface leading-5"
            >
              {profile.bio}
            </Text>
            {isLongBio ? (
              <Pressable onPress={() => setBioExpanded((v) => !v)} className="mt-0.5 self-start">
                <Text
                  style={{ color: shared.storyUnviewed }}
                  className="text-xs font-semibold"
                >
                  {bioExpanded ? 'less' : 'more'}
                </Text>
              </Pressable>
            ) : null}
          </View>
        ) : null}

        {/* Verified Connected Social Badges */}
        <ListeningNow userId={profile.userId} />
        {profile.connectedAccounts && profile.connectedAccounts.length > 0 ? (
          <View className="mt-2.5 flex-row flex-wrap gap-1.5">
            {profile.connectedAccounts.map((acc) => {
              const meta = SOCIAL_PROVIDER_META[acc.provider];
              const count = formatSocialCount(acc.count);
              const handle = acc.username.startsWith('@') ? acc.username : `@${acc.username}`;
              return (
                <Pressable
                  key={`${acc.provider}-${acc.externalId}`}
                  onPress={() => {
                    if (acc.profileUrl && /^https?:\/\//i.test(acc.profileUrl)) {
                      void Linking.openURL(acc.profileUrl).catch(() => undefined);
                    }
                  }}
                  className="flex-row items-center gap-1.5 rounded-full border border-zinc-200 dark:border-zinc-700/80 bg-zinc-100/80 dark:bg-zinc-800/70 px-2.5 py-1 active:opacity-75"
                >
                  <View style={{ backgroundColor: meta.accent }} className="w-2 h-2 rounded-full" />
                  <Text
                    className="text-[11px] font-semibold text-light-on-surface dark:text-dark-on-surface max-w-[120px]"
                    numberOfLines={1}
                  >
                    {handle}
                  </Text>
                  {acc.verified ? <BadgeCheck size={12} color={shared.infoBlue} /> : null}
                  {count ? (
                    <Text className="text-[10px] font-mono text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      {count}
                    </Text>
                  ) : null}
                </Pressable>
              );
            })}
          </View>
        ) : null}

        {/* Metadata Badges Row */}
        <View className="mt-3 flex-row flex-wrap items-center gap-x-3.5 gap-y-1.5">
          {placeLabel ? (
            <View className="flex-row items-center gap-1">
              <MapPin size={13} color={palette.onSurfaceVariant} />
              <Text className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
                {placeLabel}
              </Text>
            </View>
          ) : null}

          {safeLinkHref ? (
            <Pressable
              onPress={() => {
                void Linking.openURL(safeLinkHref).catch(() => undefined);
              }}
              className="flex-row items-center gap-1"
            >
              <Link2 size={13} color={shared.storyUnviewed} />
              <Text
                style={{ color: shared.storyUnviewed }}
                className="text-xs font-medium"
                numberOfLines={1}
              >
                {safeLinkHref.replace(/^https?:\/\//i, '').replace(/\/$/, '')}
              </Text>
            </Pressable>
          ) : null}

          <View className="flex-row items-center gap-1">
            <Calendar size={13} color={palette.onSurfaceVariant} />
            <Text className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Joined {joinedLabel}
            </Text>
          </View>

          {bornLabel ? (
            <View className="flex-row items-center gap-1">
              <Sparkles size={13} color={palette.onSurfaceVariant} />
              <Text className="text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Born {bornLabel}
              </Text>
            </View>
          ) : null}

          {profile.language ? (
            <View className="flex-row items-center gap-1">
              <Globe size={13} color={palette.onSurfaceVariant} />
              <Text className="text-xs font-mono text-light-on-surface-variant dark:text-dark-on-surface-variant uppercase">
                {profile.language}
              </Text>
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

      <CrystelModal visible={crystelOpen} onClose={() => setCrystelOpen(false)} />
    </View>
  );
}
