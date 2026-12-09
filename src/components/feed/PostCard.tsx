import * as React from 'react';
import { Image, Pressable, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { formatDistanceToNowStrict } from 'date-fns';
import {
  BadgeCheck,
  Bookmark,
  Copy,
  EyeOff,
  Flag,
  Heart,
  MessageCircle,
  MoreHorizontal,
  Pencil,
  Send,
  Share2,
  ThumbsDown,
  Trash2,
  VolumeX,
} from 'lucide-react-native';
import { Avatar } from '@/components/ui/Avatar';
import {
  ActionSheetModal,
  ConfirmModal,
  type CustomSheetAction,
} from '@/components/ui/CustomSheet';
import { Badge } from '@/components/ui/Card';
import { useToast } from '@/components/ui/Toast';
import { RichText } from './RichText';
import { LightboxModal } from './LightboxModal';
import { EditPostModal } from './EditPostModal';
import { ReportPostModal } from './ReportPostModal';
import { ShareToChatModal } from './ShareToChatModal';
import { ShareSheetModal } from '@/components/share/ShareSheetModal';
import { socialApi } from '@/lib/social-api';
import { buildReelRoute } from '@/lib/reels-utils';
import type { ShareTarget } from '@/lib/share-utils';
import type { Post } from '@/types';

export interface PostCardProps {
  post: Post;
  isOwnPost?: boolean;
  disableDetailNav?: boolean;
  onToggleLike: (post: Post) => void;
  onToggleSave: (post: Post) => void;
  onOpenComments: (post: Post) => void;
  onPressAuthor?: (authorId: string) => void;
  onDeletePost?: (postId: string) => Promise<void> | void;
  onMuteAuthor?: (authorId: string) => Promise<void> | void;
}

export function PostCard({
  post,
  isOwnPost = false,
  disableDetailNav = false,
  onToggleLike,
  onToggleSave,
  onOpenComments,
  onPressAuthor,
  onDeletePost,
  onMuteAuthor,
}: PostCardProps) {
  const router = useRouter();
  const { showToast } = useToast();
  const [optionsOpen, setOptionsOpen] = React.useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = React.useState(false);
  const [lightboxUri, setLightboxUri] = React.useState<string | null>(null);
  const [editingPost, setEditingPost] = React.useState<Post | null>(null);
  const [reportPostId, setReportPostId] = React.useState<string | null>(null);
  const [shareTarget, setShareTarget] = React.useState<ShareTarget | null>(null);
  const [expanded, setExpanded] = React.useState(false);
  const [hidden, setHidden] = React.useState(false);

  const [liked, setLiked] = React.useState(Boolean(post.likedByViewer));
  const [likeCount, setLikeCount] = React.useState(post.likeCount ?? 0);
  const [saved, setSaved] = React.useState(Boolean(post.savedByViewer));
  const [saveCount, setSaveCount] = React.useState(post.saveCount ?? 0);

  React.useEffect(() => {
    setLiked(Boolean(post.likedByViewer));
    setLikeCount(post.likeCount ?? 0);
    setSaved(Boolean(post.savedByViewer));
    setSaveCount(post.saveCount ?? 0);
  }, [post.id, post.likedByViewer, post.likeCount, post.savedByViewer, post.saveCount]);

  if (hidden) return null;

  const isReel = post.contentType === 'reel';
  const authorName = post.author?.name || post.author?.username || 'Nebron User';
  const timeAgo = post.createdAt
    ? formatDistanceToNowStrict(new Date(post.createdAt), { addSuffix: true })
    : '';
  const isEdited = Boolean(
    post.updatedAt &&
      new Date(post.updatedAt).getTime() > new Date(post.createdAt).getTime() + 1000
  );
  const isLongBody = Boolean(
    post.body && (post.body.length > 260 || post.body.split('\n').length > 6)
  );

  const handleFeedback = async (
    targetType: 'content' | 'author',
    targetId: string,
    reason: 'not_interested' | 'show_fewer_like_this' | 'mute_author'
  ) => {
    setHidden(true);
    try {
      if (reason === 'mute_author' && onMuteAuthor && targetType === 'author') {
        await onMuteAuthor(targetId);
      } else {
        await socialApi.submitFeedFeedback({ targetType, targetId, reason });
      }
      showToast(
        reason === 'mute_author' ? `Muted @${post.author?.username || 'user'}` : 'Hidden from feed',
        reason === 'show_fewer_like_this'
          ? 'We will show fewer posts like this.'
          : 'Tap Undo to restore this post.',
        'default',
        {
          label: 'Undo',
          onPress: () => {
            setHidden(false);
            void socialApi.deleteFeedFeedback(targetType, targetId).catch(() => undefined);
          },
        }
      );
    } catch {
      setHidden(false);
      showToast('Could not update feed preference', 'Please try again.', 'error');
    }
  };

  const openShareModal = () => {
    setShareTarget(
      isReel
        ? {
            kind: 'reel',
            id: post.id,
            authorUsername: post.author?.username,
            authorName: authorName,
            previewText: post.body,
            thumbnailUrl: post.imageUrl,
          }
        : {
            kind: 'post',
            id: post.id,
            authorUsername: post.author?.username,
            authorName: authorName,
            previewText: post.body,
            thumbnailUrl: post.imageUrl,
          }
    );
  };

  const sheetActions: CustomSheetAction[] = [
    {
      label: isReel ? 'Share reel' : 'Share post',
      icon: <Share2 size={16} color="#71717a" />,
      onPress: openShareModal,
    },
  ];

  if (isOwnPost) {
    if (!isReel) {
      sheetActions.push({
        label: 'Edit post',
        icon: <Pencil size={16} color="#71717a" />,
        onPress: () => setEditingPost(post),
      });
    }
    if (onDeletePost) {
      sheetActions.push({
        label: isReel ? 'Delete reel' : 'Delete post',
        destructive: true,
        icon: <Trash2 size={16} color="#ef4444" />,
        onPress: () => setConfirmDeleteOpen(true),
      });
    }
  } else {
    sheetActions.push(
      {
        label: 'Not interested',
        icon: <EyeOff size={16} color="#71717a" />,
        onPress: () => {
          void handleFeedback('content', post.id, 'not_interested');
        },
      },
      {
        label: 'Show fewer like this',
        icon: <ThumbsDown size={16} color="#71717a" />,
        onPress: () => {
          void handleFeedback('content', post.id, 'show_fewer_like_this');
        },
      }
    );
    if (post.author?.userId) {
      sheetActions.push({
        label: `Mute @${post.author.username}`,
        icon: <VolumeX size={16} color="#71717a" />,
        onPress: () => {
          void handleFeedback('author', post.author.userId, 'mute_author');
        },
      });
    }
    if (!isReel) {
      sheetActions.push({
        label: 'Report post',
        destructive: true,
        icon: <Flag size={16} color="#ef4444" />,
        onPress: () => setReportPostId(post.id),
      });
    }
  }

  const handlePressLike = () => {
    const nextLiked = !liked;
    setLiked(nextLiked);
    setLikeCount((c) => Math.max(0, c + (nextLiked ? 1 : -1)));
    onToggleLike({ ...post, likedByViewer: liked, likeCount });
  };

  const handlePressSave = () => {
    const nextSaved = !saved;
    setSaved(nextSaved);
    setSaveCount((c) => Math.max(0, c + (nextSaved ? 1 : -1)));
    onToggleSave({ ...post, savedByViewer: saved, saveCount });
  };

  const openDetail = () => {
    if (disableDetailNav) return;
    if (isReel) {
      router.push(buildReelRoute(post.id, post.author?.userId) as never);
    } else {
      router.push(`/posts/${post.id}` as never);
    }
  };

  return (
    <Pressable
      onPress={openDetail}
      className="border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 px-4 py-3.5 gap-3"
    >
      {/* Header */}
      <View className="flex-row items-center justify-between gap-2">
        <Pressable
          onPress={() => post.author?.userId && onPressAuthor?.(post.author.userId)}
          className="flex-row items-center gap-2.5 flex-1 min-w-0"
        >
          <Avatar uri={post.author?.avatarUrl} name={authorName} size="md" />
          <View className="flex-1 min-w-0">
            <View className="flex-row items-center gap-1">
              <Text
                className="text-sm font-semibold text-zinc-900 dark:text-zinc-100"
                numberOfLines={1}
              >
                {authorName}
              </Text>
              {post.author?.verified ? <BadgeCheck size={14} color="#3b82f6" /> : null}
            </View>
            <Text className="text-xs text-zinc-500" numberOfLines={1}>
              @{post.author?.username || 'user'} · {timeAgo}
              {post.viaBotId ? ` [via ${post.viaBotName || 'App'}]` : ''}
              {isEdited ? ' · Edited' : ''}
            </Text>
          </View>
        </Pressable>

        <View className="flex-row items-center gap-2">
          {post.reasonLabel ? <Badge label={post.reasonLabel} /> : null}
          <Pressable onPress={() => setOptionsOpen(true)} className="p-1.5 rounded-full">
            <MoreHorizontal size={18} color="#71717a" />
          </Pressable>
        </View>
      </View>

      {/* Body with @mention & #hashtag links + See more */}
      {Boolean(post.body?.trim()) ? (
        <View>
          <RichText
            text={post.body}
            numberOfLines={!expanded && isLongBody ? 6 : undefined}
            className="text-[15px] leading-relaxed text-zinc-900 dark:text-zinc-100"
          />
          {isLongBody ? (
            <Pressable onPress={() => setExpanded((v) => !v)} className="mt-1 self-start">
              <Text className="text-xs font-semibold text-zinc-500">
                {expanded ? 'Show less' : 'See more'}
              </Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}

      {/* Post image / reel thumbnail with Lightbox */}
      {Boolean(post.imageUrl) ? (
        <Pressable
          onPress={() => {
            if (isReel) router.push(buildReelRoute(post.id, post.author?.userId) as never);
            else setLightboxUri(post.imageUrl as string);
          }}
          className="rounded-2xl overflow-hidden border border-zinc-200 dark:border-zinc-800 bg-zinc-100 dark:bg-zinc-900 relative"
        >
          <Image
            source={{ uri: post.imageUrl as string }}
            className="w-full h-72"
            resizeMode="cover"
          />
          {isReel ? (
            <View className="absolute top-2.5 right-2.5 rounded-full bg-black/70 px-2.5 py-1">
              <Text className="text-[10px] font-semibold uppercase text-white">Reel</Text>
            </View>
          ) : null}
        </Pressable>
      ) : null}

      {/* Action Bar */}
      <View className="flex-row items-center justify-between pt-1">
        <View className="flex-row items-center gap-5">
          <Pressable onPress={handlePressLike} className="flex-row items-center gap-1.5 py-1">
            <Heart
              size={19}
              color={liked ? '#ef4444' : '#71717a'}
              fill={liked ? '#ef4444' : 'transparent'}
            />
            <Text
              className={`text-xs font-medium ${
                liked ? 'text-red-500' : 'text-zinc-600 dark:text-zinc-400'
              }`}
            >
              {likeCount}
            </Text>
          </Pressable>

          <Pressable onPress={() => onOpenComments(post)} className="flex-row items-center gap-1.5 py-1">
            <MessageCircle size={19} color="#71717a" />
            <Text className="text-xs font-medium text-zinc-600 dark:text-zinc-400">
              {post.commentCount}
            </Text>
          </Pressable>

          <Pressable
            onPress={openShareModal}
            className="flex-row items-center gap-1.5 py-1"
          >
            <Share2 size={18} color="#71717a" />
            {Boolean(post.shareCount) ? (
              <Text className="text-xs font-medium text-zinc-600 dark:text-zinc-400">
                {post.shareCount}
              </Text>
            ) : null}
          </Pressable>
        </View>

        <Pressable onPress={handlePressSave} className="flex-row items-center gap-1 p-1.5">
          <Bookmark
            size={19}
            color={saved ? '#3b82f6' : '#71717a'}
            fill={saved ? '#3b82f6' : 'transparent'}
          />
          {saveCount > 0 ? (
            <Text className="text-xs font-medium text-zinc-500">{saveCount}</Text>
          ) : null}
        </Pressable>
      </View>

      <ActionSheetModal
        visible={optionsOpen}
        title="Post options"
        subtitle={`@${post.author?.username || 'user'}`}
        actions={sheetActions}
        onClose={() => setOptionsOpen(false)}
      />

      <ConfirmModal
        visible={confirmDeleteOpen}
        title={isReel ? 'Delete reel?' : 'Delete post?'}
        message="This action cannot be undone."
        confirmLabel="Delete"
        destructive
        onConfirm={() => {
          void onDeletePost?.(post.id);
        }}
        onClose={() => setConfirmDeleteOpen(false)}
      />

      <LightboxModal uri={lightboxUri} onClose={() => setLightboxUri(null)} />
      <EditPostModal post={editingPost} onClose={() => setEditingPost(null)} />
      <ReportPostModal postId={reportPostId} onClose={() => setReportPostId(null)} />
      <ShareSheetModal target={shareTarget} onClose={() => setShareTarget(null)} />
    </Pressable>
  );
}
