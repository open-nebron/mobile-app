import type {
  Comment,
  Post,
  PostImageUploadUrlResponseLike,
  RecommendedFeedResponse,
  TrendingHashtag,
  UserFollowItem,
} from './social-types-aux';
import type {
  CommentReactionSummary,
  FollowedHashtagItem,
  RecommendationFeedItem,
  SimilarContentItem,
} from '@/types';
import { apiRequest } from './api-client';
import { normalizeAssetMime, uploadPresignedAsset, type MobileFileAsset } from './upload-helper';
import { useServerStore } from '@/stores/server-store';

export function mapRecommendationItemToPost(item: RecommendationFeedItem | Post): Post {
  if (!('content' in item) || !item.content) {
    return item as Post;
  }
  const c = item.content;
  return {
    id: c.id,
    contentType: item.contentType,
    body: c.body ?? c.caption ?? '',
    imageKey: c.imageKey ?? null,
    imageUrl: c.imageUrl ?? c.thumbnailUrl ?? null,
    blurhash: c.blurhash ?? null,
    videoUrl: c.videoUrl ?? null,
    duration: c.duration,
    mentions: c.mentions ?? [],
    hashtags: c.hashtags ?? [],
    likeCount: c.likeCount ?? 0,
    commentCount: c.commentCount ?? 0,
    saveCount: c.saveCount ?? 0,
    shareCount: c.shareCount ?? 0,
    likedByViewer: Boolean(c.likedByViewer ?? c.likedByMe),
    savedByViewer: Boolean(c.savedByViewer),
    createdAt: c.createdAt,
    updatedAt: c.updatedAt ?? null,
    author: c.author,
    recommendationReason: item.reason,
    reasonLabel: item.reasonLabel ?? c.reasonLabel ?? null,
  };
}

export const socialApi = {
  async getFeed(
    params: { limit?: number; before?: string; includeFollowedTags?: boolean } = {}
  ): Promise<{ data: Post[]; hasMore: boolean }> {
    const sp = new URLSearchParams();
    if (params.limit) sp.set('limit', String(params.limit));
    if (params.before) sp.set('before', params.before);
    if (params.includeFollowedTags) sp.set('includeFollowedTags', 'true');
    const q = sp.toString() ? `?${sp.toString()}` : '';
    return apiRequest<{ data: Post[]; hasMore: boolean }>('core', `/feed${q}`);
  },

  async getRecommendedFeed(
    cursor?: string,
    limit: number = 20
  ): Promise<RecommendedFeedResponse> {
    const sp = new URLSearchParams();
    sp.set('limit', String(limit));
    if (cursor) sp.set('before', cursor);
    const raw = await apiRequest<{
      data: Array<RecommendationFeedItem | Post>;
      hasMore: boolean;
      cursor: string | null;
      isColdStart: boolean;
    }>('recommendation', `/recommendations/feed?${sp.toString()}`);
    return {
      ...raw,
      data: (raw.data || []).map(mapRecommendationItemToPost).filter((p) => Boolean(p?.id)),
    };
  },

  async getPopularPosts(limit: number = 20): Promise<Post[]> {
    return apiRequest<Post[]>('core', `/posts/popular?limit=${limit}`);
  },

  async getPost(id: string): Promise<Post> {
    return apiRequest<Post>('core', `/posts/${encodeURIComponent(id)}`);
  },

  async createPost(payload: { body: string; imageKey?: string | null }): Promise<Post> {
    return apiRequest<Post>('core', '/posts', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async editPost(
    id: string,
    update: { body?: string; removeImage?: boolean }
  ): Promise<Post> {
    return apiRequest<Post>('core', `/posts/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(update),
    });
  },

  async deletePost(id: string): Promise<void> {
    return apiRequest<void>('core', `/posts/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  },

  async likePost(id: string): Promise<void> {
    return apiRequest<void>('core', `/posts/${encodeURIComponent(id)}/like`, {
      method: 'POST',
    });
  },

  async unlikePost(id: string): Promise<void> {
    return apiRequest<void>('core', `/posts/${encodeURIComponent(id)}/like`, {
      method: 'DELETE',
    });
  },

  async savePost(id: string): Promise<void> {
    return apiRequest<void>('core', `/posts/${encodeURIComponent(id)}/save`, {
      method: 'POST',
    });
  },

  async unsavePost(id: string): Promise<void> {
    return apiRequest<void>('core', `/posts/${encodeURIComponent(id)}/save`, {
      method: 'DELETE',
    });
  },

  async sharePost(id: string): Promise<{ url: string; shareCount: number }> {
    return apiRequest<{ url: string; shareCount: number }>(
      'core',
      `/posts/${encodeURIComponent(id)}/share`,
      { method: 'POST' }
    );
  },

  async shareComment(id: string): Promise<{ url?: string; shareCount?: number }> {
    return apiRequest<{ url?: string; shareCount?: number }>('core', '/share', {
      method: 'POST',
      body: JSON.stringify({ contentType: 'comment', contentId: id }),
    });
  },

  async getComments(
    postId: string,
    params: { limit?: number; before?: string; sort?: 'top' | 'new' } = {}
  ): Promise<Comment[]> {
    const sp = new URLSearchParams();
    if (params.limit) sp.set('limit', String(params.limit));
    if (params.before) sp.set('before', params.before);
    if (params.sort) sp.set('sort', params.sort);
    const q = sp.toString() ? `?${sp.toString()}` : '';
    return apiRequest<Comment[]>(
      'core',
      `/posts/${encodeURIComponent(postId)}/comments${q}`
    );
  },

  async createComment(
    postId: string,
    body: string,
    parentCommentId?: string | null
  ): Promise<Comment> {
    return apiRequest<Comment>('core', `/posts/${encodeURIComponent(postId)}/comments`, {
      method: 'POST',
      body: JSON.stringify(
        parentCommentId ? { body, parentCommentId } : { body }
      ),
    });
  },

  async likeComment(commentId: string): Promise<void> {
    return apiRequest<void>('core', `/comments/${encodeURIComponent(commentId)}/like`, {
      method: 'POST',
    });
  },

  async unlikeComment(commentId: string): Promise<void> {
    return apiRequest<void>('core', `/comments/${encodeURIComponent(commentId)}/like`, {
      method: 'DELETE',
    });
  },

  async deleteComment(commentId: string): Promise<void> {
    return apiRequest<void>('core', `/comments/${encodeURIComponent(commentId)}`, {
      method: 'DELETE',
    });
  },

  async getCommentReplies(
    commentId: string,
    params: { limit?: number; before?: string } = {}
  ): Promise<Comment[]> {
    const sp = new URLSearchParams();
    if (params.limit) sp.set('limit', String(params.limit));
    if (params.before) sp.set('before', params.before);
    const q = sp.toString() ? `?${sp.toString()}` : '';
    return apiRequest<Comment[]>(
      'core',
      `/comments/${encodeURIComponent(commentId)}/replies${q}`
    );
  },

  async editComment(commentId: string, body: string): Promise<Comment> {
    return apiRequest<Comment>('core', `/comments/${encodeURIComponent(commentId)}`, {
      method: 'PATCH',
      body: JSON.stringify({ body }),
    });
  },

  async pinComment(postId: string, commentId: string): Promise<void> {
    return apiRequest<void>(
      'core',
      `/posts/${encodeURIComponent(postId)}/comments/${encodeURIComponent(commentId)}/pin`,
      { method: 'POST' }
    );
  },

  async unpinComment(postId: string, commentId: string): Promise<void> {
    return apiRequest<void>(
      'core',
      `/posts/${encodeURIComponent(postId)}/comments/${encodeURIComponent(commentId)}/pin`,
      { method: 'DELETE' }
    );
  },

  async saveComment(commentId: string): Promise<void> {
    return apiRequest<void>('core', `/comments/${encodeURIComponent(commentId)}/save`, {
      method: 'POST',
    });
  },

  async unsaveComment(commentId: string): Promise<void> {
    return apiRequest<void>('core', `/comments/${encodeURIComponent(commentId)}/save`, {
      method: 'DELETE',
    });
  },

  async getSavedComments(limit: number = 30): Promise<Comment[]> {
    return apiRequest<Comment[]>(
      'core',
      `/users/me/saved/comments?limit=${limit}`
    );
  },

  async addCommentReaction(
    commentId: string,
    emoji: string
  ): Promise<{ reactions: CommentReactionSummary[] }> {
    return apiRequest<{ reactions: CommentReactionSummary[] }>(
      'core',
      `/comments/${encodeURIComponent(commentId)}/reactions/${encodeURIComponent(emoji)}`,
      { method: 'PUT' }
    );
  },

  async removeCommentReaction(
    commentId: string,
    emoji: string
  ): Promise<{ reactions: CommentReactionSummary[] }> {
    return apiRequest<{ reactions: CommentReactionSummary[] }>(
      'core',
      `/comments/${encodeURIComponent(commentId)}/reactions/${encodeURIComponent(emoji)}`,
      { method: 'DELETE' }
    );
  },

  async getSimilarContent(
    contentType: 'post' | 'reel',
    contentId: string,
    limit: number = 6
  ): Promise<{ data: SimilarContentItem[] }> {
    const sp = new URLSearchParams({
      contentType,
      contentId,
      limit: String(limit),
    });
    return apiRequest<{ data: SimilarContentItem[] }>(
      'recommendation',
      `/recommendations/similar-content?${sp.toString()}`
    );
  },

  async getPostImageUploadUrl(
    contentType: string,
    contentLength: number
  ): Promise<PostImageUploadUrlResponseLike> {
    return apiRequest<PostImageUploadUrlResponseLike>('core', '/posts/image/upload-url', {
      method: 'POST',
      body: JSON.stringify({ contentType, contentLength }),
    });
  },

  async confirmPostImage(
    objectKey: string
  ): Promise<{ verified: boolean; objectKey: string; url: string }> {
    return apiRequest('core', '/posts/image/confirm', {
      method: 'POST',
      body: JSON.stringify({ objectKey }),
    });
  },

  async uploadPostImageAsset(
    asset: MobileFileAsset
  ): Promise<{ objectKey: string; url: string }> {
    const contentType = normalizeAssetMime(asset);
    const contentLength = asset.fileSize && asset.fileSize > 0 ? asset.fileSize : 1024;
    const slot = await this.getPostImageUploadUrl(contentType, contentLength);
    await uploadPresignedAsset(slot, asset, useServerStore.getState().config);
    const confirmed = await this.confirmPostImage(slot.objectKey);
    return { objectKey: slot.objectKey, url: confirmed.url };
  },

  async submitFeedFeedback(payload: {
    targetType: 'post' | 'reel' | 'author' | 'content' | 'topic';
    targetId: string;
    reason: 'not_interested' | 'show_fewer_like_this' | 'mute_author';
  }): Promise<void> {
    return apiRequest<void>('recommendation', '/recommendations/feedback', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async deleteFeedFeedback(
    targetType: 'content' | 'author' | 'topic',
    targetId: string
  ): Promise<void> {
    return apiRequest<void>(
      'recommendation',
      `/recommendations/feedback/${encodeURIComponent(targetType)}/${encodeURIComponent(targetId)}`,
      { method: 'DELETE' }
    );
  },

  async getRecommendedReels(cursor?: string, limit: number = 25): Promise<{
    data: Array<{
      contentType: 'reel';
      content: Record<string, unknown> & { id: string };
      score: number;
      reason: string;
      reasonLabel: string | null;
    }>;
    hasMore: boolean;
    cursor: string | null;
    modelVersion: string;
    isColdStart: boolean;
  }> {
    const sp = new URLSearchParams();
    sp.set('limit', String(limit));
    if (cursor) sp.set('cursor', cursor);
    return apiRequest('recommendation', `/recommendations/reels?${sp.toString()}`);
  },

  async recordReelEvent(payload: {
    reelId: string;
    authorId?: string;
    hashtags?: string[];
    eventType?: 'watch' | 'skip_fast' | 'rewatch' | 'not_interested';
    watchTimeSec: number;
    durationSec: number;
    loops?: number;
    source?: string;
  }): Promise<void> {
    try {
      await apiRequest<void>('recommendation', '/recommendations/reels/events', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    } catch {
      // Non-blocking telemetry
    }
  },

  async createReport(data: {
    targetType: 'user' | 'post' | 'comment' | 'message';
    targetId: string;
    reason:
      | 'spam'
      | 'harassment'
      | 'hate'
      | 'sexual'
      | 'violence'
      | 'self_harm'
      | 'impersonation'
      | 'other';
    details?: string;
  }): Promise<{ reportId: string; status: string }> {
    return apiRequest<{ reportId: string; status: string }>('core', '/reports', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  async searchUsers(q: string, limit: number = 15): Promise<UserFollowItem[]> {
    const trimmed = q.trim();
    if (!trimmed) return [];
    const res = await apiRequest<{ users?: UserFollowItem[] } | UserFollowItem[]>(
      'core',
      `/users/search?q=${encodeURIComponent(trimmed)}&limit=${limit}`
    );
    return Array.isArray(res) ? res : res?.users || [];
  },

  async getTrendingHashtags(limit: number = 12): Promise<TrendingHashtag[]> {
    return apiRequest<TrendingHashtag[]>('core', `/hashtags/trending?limit=${limit}`);
  },

  async getHashtagPosts(
    tag: string,
    params: { limit?: number; tab?: 'top' | 'recent' | 'media' } = {}
  ): Promise<{ tag: string; postCount: number; data: Post[]; hasMore: boolean }> {
    const normalized = tag.replace(/^#/, '').trim().toLowerCase();
    const sp = new URLSearchParams();
    if (params.limit) sp.set('limit', String(params.limit));
    if (params.tab) sp.set('tab', params.tab);
    const q = sp.toString() ? `?${sp.toString()}` : '';
    return apiRequest('core', `/hashtags/${encodeURIComponent(normalized)}/posts${q}`);
  },

  async getHashtagSummary(tag: string): Promise<{
    tag: string;
    postCount: number;
    followerCount: number;
    followedByViewer: boolean;
  }> {
    const clean = tag.replace(/^#/, '').trim().toLowerCase();
    return apiRequest('core', `/hashtags/${encodeURIComponent(clean)}`);
  },

  async followHashtag(tag: string): Promise<void> {
    const clean = tag.replace(/^#/, '').trim().toLowerCase();
    return apiRequest<void>('core', `/hashtags/${encodeURIComponent(clean)}/follow`, {
      method: 'POST',
    });
  },

  async unfollowHashtag(tag: string): Promise<void> {
    const clean = tag.replace(/^#/, '').trim().toLowerCase();
    return apiRequest<void>('core', `/hashtags/${encodeURIComponent(clean)}/follow`, {
      method: 'DELETE',
    });
  },

  async listFollowedHashtags(limit: number = 100): Promise<{
    data: FollowedHashtagItem[];
    hasMore: boolean;
  }> {
    return apiRequest('core', `/users/me/followed-hashtags?limit=${limit}`);
  },

  async getRecommendedUsers(limit: number = 12): Promise<{
    users: Array<{
      userId: string;
      username: string;
      name: string | null;
      avatarUrl: string | null;
      verified?: boolean;
      followerCount: number;
      reason: 'followed_by_friends' | 'similar_interests' | 'popular';
      mutualFollowers: number;
    }>;
  }> {
    return apiRequest('recommendation', `/recommendations/users?limit=${limit}`);
  },

  async getUserPosts(userId: string, limit: number = 20): Promise<Post[]> {
    return apiRequest<Post[]>('core', `/users/${encodeURIComponent(userId)}/posts?limit=${limit}`);
  },

  async getSavedPosts(limit: number = 20): Promise<Post[]> {
    return apiRequest<Post[]>('core', `/users/me/saved/posts?limit=${limit}`);
  },

  async getMyLikedPosts(
    params: { limit?: number; before?: string } = {}
  ): Promise<Post[]> {
    const sp = new URLSearchParams();
    if (params.limit) sp.set('limit', String(params.limit));
    if (params.before) sp.set('before', params.before);
    const q = sp.toString() ? `?${sp.toString()}` : '';
    return apiRequest<Post[]>('core', `/users/me/likes${q}`);
  },

  async followUser(userId: string, source = 'profile'): Promise<void> {
    await apiRequest('core', `/users/${encodeURIComponent(userId)}/follow`, {
      method: 'POST',
      headers: { 'X-Follow-Source': source },
    });
  },

  async unfollowUser(userId: string): Promise<void> {
    await apiRequest('core', `/users/${encodeURIComponent(userId)}/follow`, {
      method: 'DELETE',
    });
  },

  async getFollowers(userId: string, limit: number = 30): Promise<UserFollowItem[]> {
    return apiRequest<UserFollowItem[]>('core', `/users/${encodeURIComponent(userId)}/followers?limit=${limit}`);
  },

  async getFollowing(userId: string, limit: number = 30): Promise<UserFollowItem[]> {
    return apiRequest<UserFollowItem[]>('core', `/users/${encodeURIComponent(userId)}/following?limit=${limit}`);
  },
};
