import * as React from 'react';
import { Image, Pressable, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowUpRight,
  ChevronRight,
  FileText,
  Film,
  Layers,
  Play,
  Radio,
  User,
} from 'lucide-react-native';
import { Avatar } from '@/components/ui/Avatar';
import { ReelThumbnailPreview } from '@/components/reels/ReelThumbnailPreview';
import { liveApi } from '@/lib/live-api';
import { profileApi } from '@/lib/profile-api';
import { reelsApi } from '@/lib/reels-api';
import { normalizeMediaUrl } from '@/lib/server-config';
import type { NebronLinkTarget } from '@/lib/share-utils';
import { socialApi } from '@/lib/social-api';
import { useAppTheme } from '@/lib/theme';
import { useServerStore } from '@/stores/server-store';

function formatCompactPlays(count?: number | null): string {
  const n = count ?? 0;
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1).replace(/\.0$/, '')}k`;
  return String(n);
}

function formatDurationClock(seconds?: number | null): string {
  const total = Math.max(0, Math.round(seconds ?? 0));
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

function extractQuotedName(messageBody?: string | null): string | null {
  if (!messageBody) return null;
  const match = messageBody.match(/"([^"\n]{1,80})"/);
  return match?.[1]?.trim() || null;
}

function ReelLinkCard({ link }: { link: NebronLinkTarget }) {
  const router = useRouter();
  const { palette } = useAppTheme();
  const serverConfig = useServerStore((s) => s.config);

  const reelQuery = useQuery({
    queryKey: ['reel', link.id],
    queryFn: () => reelsApi.getReelById(link.id),
    staleTime: 60_000,
  });

  const reel = reelQuery.data;
  const thumbUri = normalizeMediaUrl(reel?.thumbnailUrl, serverConfig);
  const videoUri = normalizeMediaUrl(reel?.videoUrl, serverConfig);
  const authorAvatar = normalizeMediaUrl(reel?.author?.avatarUrl, serverConfig);

  return (
    <Pressable
      onPress={() => router.push(link.route as never)}
      className="mt-1.5 w-52 h-72 rounded-xl overflow-hidden bg-light-surface-container-low dark:bg-dark-surface-container-low active:opacity-90"
    >
      <View className="flex-1 bg-dark-surface-container-lowest">
        <ReelThumbnailPreview thumbnailUrl={thumbUri} videoUrl={videoUri} iconSize={30} />
        <View className="absolute inset-0 bg-black/35" />

        {/* Top bar: Author + Duration */}
        <View className="absolute top-2.5 left-2.5 right-2.5 flex-row items-center justify-between gap-2">
          <View className="flex-row items-center gap-1.5 flex-1 min-w-0">
            <Avatar
              uri={authorAvatar}
              name={reel?.author?.name || reel?.author?.username || 'Creator'}
              size="xs"
            />
            <Text className="font-mono text-xs text-white shrink" numberOfLines={1}>
              @{reel?.author?.username || 'creator'}
            </Text>
          </View>
          {reel?.duration ? (
            <View className="px-2 py-0.5 rounded-full bg-black/70">
              <Text className="font-mono text-[11px] text-white">
                {formatDurationClock(reel.duration)}
              </Text>
            </View>
          ) : null}
        </View>

        {/* Center Play Button */}
        <View className="absolute inset-0 items-center justify-center">
          <View className="w-11 h-11 rounded-full bg-black/65 items-center justify-center">
            <Play size={20} color="#ffffff" fill="#ffffff" />
          </View>
        </View>

        {/* Bottom Metadata */}
        <View className="absolute bottom-0 left-0 right-0 bg-black/55 px-3 py-2.5">
          <Text className="text-xs font-semibold text-white" numberOfLines={2}>
            {reel?.caption || link.label}
          </Text>
          <Text
            style={{ color: palette.outlineVariant }}
            className="font-mono text-[11px] text-zinc-300 mt-0.5"
            numberOfLines={1}
          >
            {reel ? `${formatCompactPlays(reel.viewCount)} plays` : link.cta}
          </Text>
        </View>
      </View>
    </Pressable>
  );
}

function PostLinkCard({
  link,
  messageBody,
}: {
  link: NebronLinkTarget;
  messageBody?: string | null;
}) {
  const router = useRouter();
  const { palette } = useAppTheme();
  const serverConfig = useServerStore((s) => s.config);

  const postQuery = useQuery({
    queryKey: ['post', link.id],
    queryFn: () => socialApi.getPost(link.id),
    staleTime: 60_000,
  });

  const post = postQuery.data;
  const imageUri = normalizeMediaUrl(post?.imageUrl, serverConfig);
  const avatarUri = normalizeMediaUrl(post?.author?.avatarUrl, serverConfig);
  const snippet = post?.body || extractQuotedName(messageBody) || link.cta;

  return (
    <Pressable
      onPress={() => router.push(link.route as never)}
      className="mt-1.5 w-72 rounded-xl overflow-hidden bg-light-surface-container-low dark:bg-dark-surface-container-low active:opacity-90"
    >
      <View className="px-3 py-2 flex-row items-center justify-between gap-2">
        <View className="flex-row items-center gap-2 flex-1 min-w-0">
          <Avatar
            uri={avatarUri}
            name={post?.author?.name || post?.author?.username || 'Post'}
            size="xs"
          />
          <Text
            className="font-mono text-xs text-light-on-surface dark:text-dark-on-surface shrink"
            numberOfLines={1}
          >
            {post?.author?.username ? `@${post.author.username}` : link.label}
          </Text>
        </View>
        <ArrowUpRight size={14} color={palette.onSurfaceVariant} />
      </View>

      {imageUri ? (
        <Image
          source={{ uri: imageUri }}
          className="w-full h-36 bg-light-surface-container dark:bg-dark-surface-container"
          resizeMode="cover"
        />
      ) : null}

      <View className="px-3 py-2.5">
        <Text
          className="text-xs leading-4 text-light-on-surface dark:text-dark-on-surface"
          numberOfLines={3}
        >
          {snippet}
        </Text>
      </View>
    </Pressable>
  );
}

function ProfileLinkCard({ link }: { link: NebronLinkTarget }) {
  const router = useRouter();
  const serverConfig = useServerStore((s) => s.config);

  const userQuery = useQuery({
    queryKey: ['user', link.id],
    queryFn: () => profileApi.getUserById(link.id),
    staleTime: 120_000,
  });

  const user = userQuery.data;
  const avatarUri = normalizeMediaUrl(user?.avatarUrl, serverConfig);

  return (
    <Pressable
      onPress={() => router.push(link.route as never)}
      className="mt-1.5 w-72 rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container-low px-3 py-2.5 flex-row items-center justify-between gap-3 active:opacity-85"
    >
      <View className="flex-row items-center gap-2.5 flex-1 min-w-0">
        <Avatar
          uri={avatarUri}
          name={user?.name || user?.username || link.label}
          size="md"
        />
        <View className="flex-1 min-w-0">
          <Text
            className="text-sm font-semibold text-light-on-surface dark:text-dark-on-surface"
            numberOfLines={1}
          >
            {user?.name || user?.username || link.label}
          </Text>
          <Text
            className="font-mono text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5"
            numberOfLines={1}
          >
            {user?.username ? `@${user.username}` : link.cta}
          </Text>
        </View>
      </View>
      <View className="px-3 py-1 rounded-full bg-light-surface-container-high dark:bg-dark-surface-container-high">
        <Text className="text-xs font-semibold text-light-on-surface dark:text-dark-on-surface">
          View
        </Text>
      </View>
    </Pressable>
  );
}

function SpaceInviteLinkCard({
  link,
  messageBody,
}: {
  link: NebronLinkTarget;
  messageBody?: string | null;
}) {
  const router = useRouter();
  const { shared } = useAppTheme();
  const spaceName = extractQuotedName(messageBody) || 'Space Invite';

  return (
    <Pressable
      onPress={() => router.push(link.route as never)}
      className="mt-1.5 w-72 rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container-low p-3 flex-row items-center justify-between gap-3 active:opacity-85"
    >
      <View className="flex-row items-center gap-3 flex-1 min-w-0">
        <View className="w-11 h-11 rounded-lg bg-light-surface-container dark:bg-dark-surface-container items-center justify-center">
          <Layers size={20} color={shared.storyUnviewed} />
        </View>
        <View className="flex-1 min-w-0">
          <Text
            className="text-sm font-semibold text-light-on-surface dark:text-dark-on-surface"
            numberOfLines={1}
          >
            {spaceName}
          </Text>
          <Text
            className="font-mono text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5"
            numberOfLines={1}
          >
            Space Invite · Tap to join
          </Text>
        </View>
      </View>
      <View
        style={{ backgroundColor: shared.storyUnviewed }}
        className="px-3.5 py-1.5 rounded-full"
      >
        <Text className="text-xs font-semibold text-dark-on-primary">Join</Text>
      </View>
    </Pressable>
  );
}

function LiveStreamLinkCard({
  link,
  messageBody,
}: {
  link: NebronLinkTarget;
  messageBody?: string | null;
}) {
  const router = useRouter();
  const { shared } = useAppTheme();
  const serverConfig = useServerStore((s) => s.config);

  const streamQuery = useQuery({
    queryKey: ['live-stream', link.id],
    queryFn: () => liveApi.getStream(link.id),
    enabled: Boolean(link.id),
    staleTime: 15_000,
  });

  const stream = streamQuery.data;
  const thumbUri = normalizeMediaUrl(stream?.thumbnailUrl, serverConfig);
  const title = stream?.title || extractQuotedName(messageBody) || 'Live Stream';

  return (
    <Pressable
      onPress={() => router.push(link.route as never)}
      className="mt-1.5 w-72 rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container-low p-2.5 flex-row items-center gap-3 active:opacity-85"
    >
      <View className="w-20 h-14 rounded-lg overflow-hidden bg-light-surface-container dark:bg-dark-surface-container items-center justify-center">
        {thumbUri ? (
          <Image source={{ uri: thumbUri }} className="w-full h-full" resizeMode="cover" />
        ) : (
          <Radio size={20} color={shared.likeActive} />
        )}
        <View
          style={{ backgroundColor: shared.likeActive }}
          className="absolute top-1 left-1 px-1.5 py-0.5 rounded-sm"
        >
          <Text className="font-mono text-[9px] font-bold text-white">LIVE</Text>
        </View>
      </View>

      <View className="flex-1 min-w-0">
        <Text
          className="text-sm font-semibold text-light-on-surface dark:text-dark-on-surface"
          numberOfLines={1}
        >
          {title}
        </Text>
        <Text
          className="font-mono text-xs text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5"
          numberOfLines={1}
        >
          {stream
            ? `@${stream.host?.username || 'creator'} · ${formatCompactPlays(stream.viewerCount)} watching`
            : link.cta}
        </Text>
      </View>
    </Pressable>
  );
}

export function NebronRichLinkCard({
  link,
  messageBody,
}: {
  link: NebronLinkTarget;
  messageBody?: string | null;
}) {
  const router = useRouter();
  const { palette, shared } = useAppTheme();

  if (link.kind === 'reel') return <ReelLinkCard link={link} />;
  if (link.kind === 'post') return <PostLinkCard link={link} messageBody={messageBody} />;
  if (link.kind === 'profile') return <ProfileLinkCard link={link} />;
  if (link.kind === 'space_invite') {
    return <SpaceInviteLinkCard link={link} messageBody={messageBody} />;
  }
  if (link.kind === 'live') return <LiveStreamLinkCard link={link} messageBody={messageBody} />;

  const FallbackIcon = link.kind === 'sticker_pack' ? Film : FileText;
  return (
    <Pressable
      onPress={() => router.push(link.route as never)}
      className="mt-1.5 w-72 rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container-low px-3 py-2.5 flex-row items-center gap-2.5 active:opacity-85"
    >
      <View className="w-8 h-8 rounded-lg bg-light-surface-container dark:bg-dark-surface-container items-center justify-center">
        <FallbackIcon size={16} color={shared.infoBlue} />
      </View>
      <View className="flex-1 min-w-0">
        <Text
          className="text-xs font-semibold text-light-on-surface dark:text-dark-on-surface"
          numberOfLines={1}
        >
          {link.label}
        </Text>
        <Text
          style={{ color: shared.infoBlue }}
          className="text-[11px] font-medium"
          numberOfLines={1}
        >
          {link.cta}
        </Text>
      </View>
      <ChevronRight size={15} color={palette.onSurfaceVariant} />
    </Pressable>
  );
}
