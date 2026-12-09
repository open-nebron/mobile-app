import * as React from 'react';
import {
  ActivityIndicator,
  Pressable,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { formatDistanceToNowStrict } from 'date-fns';
import {
  BadgeCheck,
  Bookmark,
  ChevronDown,
  ChevronUp,
  Copy,
  Flag,
  Heart,
  MoreHorizontal,
  Pencil,
  Pin,
  PinOff,
  Share2,
  SmilePlus,
  Trash2,
} from 'lucide-react-native';
import { Avatar } from '@/components/ui/Avatar';
import {
  ActionSheetModal,
  ConfirmModal,
  type CustomSheetAction,
} from '@/components/ui/CustomSheet';
import { useToast } from '@/components/ui/Toast';
import { useProfile } from '@/hooks/useProfile';
import { socialApi } from '@/lib/social-api';
import { RichText } from './RichText';
import { ReportPostModal } from './ReportPostModal';
import { ShareSheetModal } from '@/components/share/ShareSheetModal';
import type { ShareTarget } from '@/lib/share-utils';
import type { Comment } from '@/types';

const COMMENT_QUICK_REACTIONS = ['❤️', '👍', '😂', '😮', '😢', '🔥'];

export function CommentThreadItem({
  comment,
  targetId,
  targetType,
  postAuthorId,
  isReply = false,
  onReply,
  onChanged,
  onCloseModal,
}: {
  comment: Comment;
  targetId: string;
  targetType: 'post' | 'reel';
  postAuthorId?: string;
  isReply?: boolean;
  onReply?: (comment: Comment) => void;
  onChanged: () => void;
  onCloseModal?: () => void;
}) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const { data: myProfile } = useProfile();

  const [liked, setLiked] = React.useState(Boolean(comment.likedByViewer));
  const [likeCount, setLikeCount] = React.useState(comment.likeCount ?? 0);
  const [saved, setSaved] = React.useState(Boolean(comment.savedByViewer));
  const [reactions, setReactions] = React.useState(comment.reactions || []);
  const [showReactionsBar, setShowReactionsBar] = React.useState(false);
  const [repliesExpanded, setRepliesExpanded] = React.useState(false);
  const [optionsOpen, setOptionsOpen] = React.useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = React.useState(false);
  const [reportOpen, setReportOpen] = React.useState(false);
  const [shareTarget, setShareTarget] = React.useState<ShareTarget | null>(null);
  const [isEditing, setIsEditing] = React.useState(false);
  const [editBody, setEditBody] = React.useState(comment.body);

  React.useEffect(() => {
    setLiked(Boolean(comment.likedByViewer));
    setLikeCount(comment.likeCount ?? 0);
    setSaved(Boolean(comment.savedByViewer));
    setReactions(comment.reactions || []);
    setEditBody(comment.body);
  }, [
    comment.body,
    comment.id,
    comment.likeCount,
    comment.likedByViewer,
    comment.reactions,
    comment.savedByViewer,
  ]);

  const viewerId = myProfile?.userId;
  const isCommentOwner = Boolean(viewerId && comment.author?.userId === viewerId);
  const isContentAuthor = Boolean(viewerId && postAuthorId && postAuthorId === viewerId);
  const replyCount = comment.replyCount ?? comment.topReplies?.length ?? 0;

  const repliesQuery = useQuery({
    queryKey: ['comment-replies', comment.id],
    queryFn: () => socialApi.getCommentReplies(comment.id, { limit: 30 }),
    enabled: Boolean(repliesExpanded && !isReply),
  });

  const editMutation = useMutation({
    mutationFn: () => socialApi.editComment(comment.id, editBody.trim()),
    onSuccess: () => {
      setIsEditing(false);
      onChanged();
    },
    onError: (err: Error) => {
      showToast('Edit failed', err.message || 'Could not edit comment.', 'error');
    },
  });

  const handleToggleLike = async () => {
    const nextLiked = !liked;
    setLiked(nextLiked);
    setLikeCount((c) => Math.max(0, c + (nextLiked ? 1 : -1)));
    try {
      if (nextLiked) await socialApi.likeComment(comment.id);
      else await socialApi.unlikeComment(comment.id);
    } catch {
      onChanged();
    }
  };

  const handleToggleSave = async () => {
    const next = !saved;
    setSaved(next);
    try {
      if (next) await socialApi.saveComment(comment.id);
      else await socialApi.unsaveComment(comment.id);
      showToast(next ? 'Comment saved' : 'Removed from saved', undefined, 'success');
      void queryClient.invalidateQueries({ queryKey: ['saved-comments'] });
    } catch {
      setSaved(!next);
    }
  };

  const handleToggleReaction = async (emoji: string) => {
    setShowReactionsBar(false);
    const existing = reactions.find((r) => r.emoji === emoji);
    const hasReacted = Boolean(viewerId && existing?.userIds.includes(viewerId));
    try {
      const res = hasReacted
        ? await socialApi.removeCommentReaction(comment.id, emoji)
        : await socialApi.addCommentReaction(comment.id, emoji);
      setReactions(res.reactions || []);
      onChanged();
    } catch {
      showToast('Reaction failed', 'Could not update reaction.', 'error');
    }
  };

  const sheetActions: CustomSheetAction[] = [
    {
      label: saved ? 'Unsave comment' : 'Save comment',
      icon: <Bookmark size={17} color="#3b82f6" />,
      onPress: () => {
        void handleToggleSave();
      },
    },
    {
      label: 'Share comment',
      icon: <Share2 size={17} color="#71717a" />,
      onPress: () => {
        setShareTarget({
          kind: 'comment',
          commentId: comment.id,
          parentId: targetId,
          parentType: targetType,
          authorUsername: comment.author?.username,
          body: comment.body,
        });
      },
    },
    ...(isContentAuthor && targetType === 'post' && !isReply
      ? [
          {
            label: comment.pinned ? 'Unpin comment' : 'Pin comment',
            icon: comment.pinned ? (
              <PinOff size={17} color="#71717a" />
            ) : (
              <Pin size={17} color="#f59e0b" />
            ),
            onPress: () => {
              const fn = comment.pinned
                ? socialApi.unpinComment(targetId, comment.id)
                : socialApi.pinComment(targetId, comment.id);
              void fn
                .then(() => {
                  onChanged();
                  showToast(
                    comment.pinned ? 'Comment unpinned' : 'Comment pinned',
                    undefined,
                    'success'
                  );
                })
                .catch(() => {
                  showToast('Action failed', 'Could not update pin status.', 'error');
                });
            },
          },
        ]
      : []),
    ...(isCommentOwner
      ? [
          {
            label: 'Edit comment',
            icon: <Pencil size={17} color="#71717a" />,
            onPress: () => setIsEditing(true),
          },
          {
            label: 'Delete comment',
            icon: <Trash2 size={17} color="#ef4444" />,
            destructive: true,
            onPress: () => setConfirmDeleteOpen(true),
          },
        ]
      : [
          {
            label: 'Report comment',
            icon: <Flag size={17} color="#ef4444" />,
            destructive: true,
            onPress: () => setReportOpen(true),
          },
        ]),
  ];

  const displayedReplies = repliesExpanded
    ? repliesQuery.data || comment.topReplies || []
    : [];

  return (
    <View className={isReply ? 'pl-9 pt-2' : ''}>
      {comment.pinned && !isReply ? (
        <View className="flex-row items-center gap-1 mb-1 ml-10">
          <Pin size={11} color="#f59e0b" />
          <Text className="text-[11px] font-semibold text-amber-500">Pinned by author</Text>
        </View>
      ) : null}

      <View className="flex-row gap-3 items-start">
        <Pressable
          onPress={() => {
            onCloseModal?.();
            if (comment.author?.userId) {
              router.push(`/users/${comment.author.userId}` as never);
            }
          }}
        >
          <Avatar
            uri={comment.author?.avatarUrl}
            name={comment.author?.name || comment.author?.username}
            size={isReply ? 'xs' : 'sm'}
          />
        </Pressable>

        <View className="flex-1 gap-1">
          <View className="flex-row items-center justify-between">
            <View className="flex-row items-center gap-1.5 flex-1 mr-2">
              <Text
                className="text-xs font-semibold text-zinc-900 dark:text-zinc-100"
                numberOfLines={1}
              >
                {comment.author?.name || comment.author?.username}
              </Text>
              {comment.author?.verified ? <BadgeCheck size={12} color="#3b82f6" /> : null}
              <Text className="text-[11px] text-zinc-500">
                {comment.createdAt
                  ? formatDistanceToNowStrict(new Date(comment.createdAt), { addSuffix: true })
                  : ''}
                {comment.viaBotId ? ` [via ${comment.viaBotName || 'App'}]` : ''}
                {comment.editedAt ? ' · edited' : ''}
              </Text>
            </View>

            <Pressable onPress={() => setOptionsOpen(true)} className="p-1">
              <MoreHorizontal size={15} color="#71717a" />
            </Pressable>
          </View>

          {isEditing ? (
            <View className="gap-2 pt-1">
              <TextInput
                value={editBody}
                onChangeText={setEditBody}
                multiline
                className="rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3 py-2 text-sm text-zinc-900 dark:text-zinc-100"
              />
              <View className="flex-row gap-2">
                <Pressable
                  onPress={() => {
                    setIsEditing(false);
                    setEditBody(comment.body);
                  }}
                  className="px-3 py-1 rounded-lg border border-zinc-300 dark:border-zinc-700"
                >
                  <Text className="text-xs text-zinc-600 dark:text-zinc-300">Cancel</Text>
                </Pressable>
                <Pressable
                  disabled={!editBody.trim() || editMutation.isPending}
                  onPress={() => editMutation.mutate()}
                  className="px-3 py-1 rounded-lg bg-zinc-900 dark:bg-zinc-100"
                >
                  <Text className="text-xs font-semibold text-white dark:text-zinc-950">
                    {editMutation.isPending ? 'Saving...' : 'Save'}
                  </Text>
                </Pressable>
              </View>
            </View>
          ) : (
            <RichText
              text={comment.deleted ? '(deleted comment)' : comment.body}
              className="text-sm text-zinc-800 dark:text-zinc-200 leading-snug"
            />
          )}

          {/* Comment Emoji Reaction Pills */}
          {reactions.some((r) => r.count > 0) ? (
            <View className="flex-row flex-wrap gap-1.5 pt-1">
              {reactions
                .filter((r) => r.count > 0)
                .map((r) => {
                  const reacted = Boolean(viewerId && r.userIds.includes(viewerId));
                  return (
                    <Pressable
                      key={r.emoji}
                      onPress={() => {
                        void handleToggleReaction(r.emoji);
                      }}
                      className={`flex-row items-center gap-1 rounded-full border px-2 py-0.5 ${
                        reacted
                          ? 'border-blue-500/50 bg-blue-500/15'
                          : 'border-zinc-200 dark:border-zinc-800 bg-zinc-100 dark:bg-zinc-900'
                      }`}
                    >
                      <Text className="text-xs">{r.emoji}</Text>
                      <Text
                        className={`text-[11px] font-medium ${
                          reacted ? 'text-blue-500' : 'text-zinc-500'
                        }`}
                      >
                        {r.count}
                      </Text>
                    </Pressable>
                  );
                })}
            </View>
          ) : null}

          {/* Quick Emoji Picker Bar */}
          {showReactionsBar ? (
            <View className="flex-row items-center gap-1.5 rounded-full border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-2.5 py-1 self-start mt-1">
              {COMMENT_QUICK_REACTIONS.map((emoji) => (
                <Pressable
                  key={emoji}
                  onPress={() => {
                    void handleToggleReaction(emoji);
                  }}
                  className="px-1 py-0.5"
                >
                  <Text className="text-base">{emoji}</Text>
                </Pressable>
              ))}
            </View>
          ) : null}

          {/* Action Row */}
          <View className="flex-row items-center gap-4 pt-1">
            <Pressable
              onPress={() => {
                void handleToggleLike();
              }}
              className="flex-row items-center gap-1"
            >
              <Heart
                size={13}
                color={liked ? '#ef4444' : '#71717a'}
                fill={liked ? '#ef4444' : 'transparent'}
              />
              <Text className={`text-[11px] ${liked ? 'text-red-500' : 'text-zinc-500'}`}>
                {likeCount}
              </Text>
            </Pressable>

            {onReply && !isReply ? (
              <Pressable onPress={() => onReply(comment)}>
                <Text className="text-[11px] font-medium text-zinc-500">Reply</Text>
              </Pressable>
            ) : null}

            <Pressable onPress={() => setShowReactionsBar((s) => !s)}>
              <SmilePlus size={14} color="#71717a" />
            </Pressable>

            <Pressable
              onPress={() => {
                void handleToggleSave();
              }}
            >
              <Bookmark
                size={13}
                color={saved ? '#3b82f6' : '#71717a'}
                fill={saved ? '#3b82f6' : 'transparent'}
              />
            </Pressable>
          </View>

          {/* Expand / Collapse Replies Toggle */}
          {!isReply && replyCount > 0 ? (
            <Pressable
              onPress={() => setRepliesExpanded((v) => !v)}
              className="flex-row items-center gap-1 pt-1 self-start"
            >
              {repliesExpanded ? (
                <ChevronUp size={13} color="#3b82f6" />
              ) : (
                <ChevronDown size={13} color="#3b82f6" />
              )}
              <Text className="text-xs font-semibold text-blue-500">
                {repliesExpanded
                  ? 'Hide replies'
                  : `View ${replyCount} ${replyCount === 1 ? 'reply' : 'replies'}`}
              </Text>
            </Pressable>
          ) : null}
        </View>
      </View>

      {repliesExpanded ? (
        repliesQuery.isLoading && displayedReplies.length === 0 ? (
          <ActivityIndicator size="small" color="#71717a" className="py-2 pl-9" />
        ) : (
          displayedReplies.map((rep) => (
            <CommentThreadItem
              key={rep.id}
              comment={rep}
              targetId={targetId}
              targetType={targetType}
              postAuthorId={postAuthorId}
              isReply
              onChanged={() => {
                void repliesQuery.refetch();
                onChanged();
              }}
              onCloseModal={onCloseModal}
            />
          ))
        )
      ) : null}

      <ActionSheetModal
        visible={optionsOpen}
        title="Comment options"
        actions={sheetActions}
        onClose={() => setOptionsOpen(false)}
      />

      <ConfirmModal
        visible={confirmDeleteOpen}
        title="Delete comment?"
        message="This comment will be removed."
        confirmLabel="Delete"
        destructive
        onConfirm={() => {
          void socialApi
            .deleteComment(comment.id)
            .then(() => {
              setConfirmDeleteOpen(false);
              onChanged();
              showToast('Comment deleted', undefined, 'success');
            })
            .catch(() => {
              showToast('Delete failed', 'Could not delete comment.', 'error');
            });
        }}
        onClose={() => setConfirmDeleteOpen(false)}
      />

      <ReportPostModal
        targetType="comment"
        targetId={reportOpen ? comment.id : null}
        title="Report comment"
        onClose={() => setReportOpen(false)}
      />

      <ShareSheetModal target={shareTarget} onClose={() => setShareTarget(null)} />
    </View>
  );
}
