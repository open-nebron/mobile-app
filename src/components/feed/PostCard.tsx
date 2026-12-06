import * as React from 'react';
import { Alert, Image, Pressable, Share, Text, View } from 'react-native';
import { formatDistanceToNowStrict } from 'date-fns';
import {
  BadgeCheck,
  Bookmark,
  Heart,
  MessageCircle,
  MoreHorizontal,
  Share2,
} from 'lucide-react-native';
import { Avatar } from '@/components/ui/Avatar';
import { Badge } from '@/components/ui/Card';
import type { Post } from '@/types';

export interface PostCardProps {
  post: Post;
  isOwnPost?: boolean;
  onToggleLike: (post: Post) => void;
  onToggleSave: (post: Post) => void;
  onOpenComments: (post: Post) => void;
  onPressAuthor?: (authorId: string) => void;
  onDeletePost?: (postId: string) => void;
  onMuteAuthor?: (authorId: string) => void;
}

export function PostCard({
  post,
  isOwnPost = false,
  onToggleLike,
  onToggleSave,
  onOpenComments,
  onPressAuthor,
  onDeletePost,
  onMuteAuthor,
}: PostCardProps) {
  const authorName = post.author?.name || post.author?.username || 'Nebron User';
  const timeAgo = post.createdAt
    ? formatDistanceToNowStrict(new Date(post.createdAt), { addSuffix: true })
    : '';

  const handleMore = () => {
    const actions: Array<{ text: string; style?: 'destructive' | 'cancel'; onPress?: () => void }> = [];
    if (isOwnPost && onDeletePost) {
      actions.push({
        text: 'Delete post',
        style: 'destructive',
        onPress: () => onDeletePost(post.id),
      });
    } else if (onMuteAuthor && post.author?.userId) {
      actions.push({
        text: `Mute @${post.author.username}`,
        onPress: () => onMuteAuthor(post.author.userId),
      });
    }
    actions.push({ text: 'Cancel', style: 'cancel' });
    Alert.alert('Post options', undefined, actions);
  };

  const handleShare = async () => {
    try {
      await Share.share({
        message: `${authorName}: ${post.body || 'Check out this post on Nebron'}`,
      });
    } catch {
      // User dismissed share sheet
    }
  };

  return (
    <View className="border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 px-4 py-3.5 gap-3">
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
              {post.author?.verified && (
                <BadgeCheck size={14} color="#3b82f6" />
              )}
            </View>
            <Text className="text-xs text-zinc-500" numberOfLines={1}>
              @{post.author?.username || 'user'} · {timeAgo}
            </Text>
          </View>
        </Pressable>

        <View className="flex-row items-center gap-2">
          {post.reasonLabel && <Badge label={post.reasonLabel} />}
          <Pressable onPress={handleMore} className="p-1.5 rounded-full">
            <MoreHorizontal size={18} color="#71717a" />
          </Pressable>
        </View>
      </View>

      {/* Body */}
      {Boolean(post.body?.trim()) && (
        <Text className="text-[15px] leading-relaxed text-zinc-900 dark:text-zinc-100">
          {post.body}
        </Text>
      )}

      {/* Post image / reel thumbnail */}
      {Boolean(post.imageUrl) ? (
        <View className="rounded-2xl overflow-hidden border border-zinc-200 dark:border-zinc-800 bg-zinc-100 dark:bg-zinc-900 relative">
          <Image
            source={{ uri: post.imageUrl as string }}
            className="w-full h-72"
            resizeMode="cover"
          />
          {post.contentType === 'reel' ? (
            <View className="absolute top-2.5 right-2.5 rounded-full bg-black/65 px-2.5 py-1">
              <Text className="text-[10px] font-semibold uppercase text-white">Reel</Text>
            </View>
          ) : null}
        </View>
      ) : null}

      {/* Action Bar */}
      <View className="flex-row items-center justify-between pt-1">
        <View className="flex-row items-center gap-5">
          <Pressable
            onPress={() => onToggleLike(post)}
            className="flex-row items-center gap-1.5 py-1"
          >
            <Heart
              size={19}
              color={post.likedByViewer ? '#ef4444' : '#71717a'}
              fill={post.likedByViewer ? '#ef4444' : 'transparent'}
            />
            <Text
              className={`text-xs font-medium ${
                post.likedByViewer
                  ? 'text-red-500'
                  : 'text-zinc-600 dark:text-zinc-400'
              }`}
            >
              {post.likeCount}
            </Text>
          </Pressable>

          <Pressable
            onPress={() => onOpenComments(post)}
            className="flex-row items-center gap-1.5 py-1"
          >
            <MessageCircle size={19} color="#71717a" />
            <Text className="text-xs font-medium text-zinc-600 dark:text-zinc-400">
              {post.commentCount}
            </Text>
          </Pressable>

          <Pressable onPress={handleShare} className="flex-row items-center gap-1.5 py-1">
            <Share2 size={18} color="#71717a" />
            {Boolean(post.shareCount) && (
              <Text className="text-xs font-medium text-zinc-600 dark:text-zinc-400">
                {post.shareCount}
              </Text>
            )}
          </Pressable>
        </View>

        <Pressable onPress={() => onToggleSave(post)} className="p-1.5">
          <Bookmark
            size={19}
            color={post.savedByViewer ? '#18181b' : '#71717a'}
            fill={post.savedByViewer ? '#71717a' : 'transparent'}
          />
        </Pressable>
      </View>
    </View>
  );
}
