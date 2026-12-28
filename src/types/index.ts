export type UserTheme = 'light' | 'dark' | 'system';
export type MessageRequestPolicy = 'everyone' | 'known' | 'nobody';
export type PrivacyVisibility = 'everyone' | 'contacts' | 'nobody';

export interface UserPrivacy {
  showOnlineStatus: PrivacyVisibility;
  showLastSeen: PrivacyVisibility;
  sendReadReceipts: boolean;
}

export interface AuthUser {
  userId: string;
  email: string;
  sessionId?: string;
}

export interface LoginResponse {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
}

export interface RefreshResponse {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
}

export interface RegisterResponse {
  userId: string;
}

export type SocialConnectionProvider = 'youtube' | 'github' | 'facebook' | 'x' | 'linkedin';

export interface ConnectedSocialAccount {
  provider: SocialConnectionProvider;
  externalId: string;
  username: string;
  name: string | null;
  avatar: string | null;
  count: number | null;
  countLabel: 'subscribers' | 'followers' | 'connections';
  profileUrl: string | null;
  verified: boolean;
  connectedAt: string;
  verifiedAt: string;
}

export interface UserProfile {
  userId: string;
  username: string;
  name: string | null;
  dateOfBirth: string | null;
  about: string | null;
  bio: string | null;
  link?: string | null;
  language: string;
  theme: UserTheme;
  avatarUrl: string | null;
  bannerUrl: string | null;
  messageRequestPolicy?: MessageRequestPolicy;
  followerCount?: number;
  followingCount?: number;
  postCount?: number;
  isFollowingViewer?: boolean;
  isFollowedByViewer?: boolean;
  isAdmin?: boolean;
  isBanned?: boolean;
  verified?: boolean;
  verifiedAt?: string | null;
  verificationCategory?: string | null;
  isPrivate?: boolean;
  enableCreatorStudio?: boolean;
  connectedAccounts?: ConnectedSocialAccount[];
  presence?: 'active' | 'away' | 'focus' | 'hidden' | 'offline';
  presenceVisibility?: 'everyone' | 'followers' | 'mutuals' | 'nobody';
  focus_auto_reply?: string | null;
  focus_auto_reply_enabled?: boolean;
  hasPendingRequest?: boolean;
  pendingRequestId?: string | null;
  premiumPlan?: 'free' | 'crystel_lite' | 'crystel';
  premiumUntil?: string | null;
  premiumBadgeLabel?: string | null;
  premiumBadgeColor?: string | null;
  driveBoostGb?: number;
  includedBoosts?: number;
  createdAt: string;
  updatedAt: string | null;
}

export interface PostAuthor {
  userId: string;
  username: string;
  name: string | null;
  avatarUrl: string | null;
  verified?: boolean;
}

export interface CommentReactionSummary {
  emoji: string;
  count: number;
  userIds: string[];
}

export interface Comment {
  id: string;
  postId?: string;
  reelId?: string;
  targetType?: 'post' | 'reel';
  parentCommentId?: string | null;
  replyToUserId?: string | null;
  body: string;
  likeCount?: number;
  replyCount?: number;
  likedByViewer?: boolean;
  savedByViewer?: boolean;
  pinned?: boolean;
  editedAt?: string | null;
  viaBotId?: string | null;
  viaBotName?: string | null;
  deleted?: boolean;
  createdAt: string;
  author: PostAuthor;
  topReplies?: Comment[];
  reactions?: CommentReactionSummary[];
}

export interface Post {
  id: string;
  contentType?: 'post' | 'reel';
  body: string;
  imageKey?: string | null;
  imageUrl?: string | null;
  blurhash?: string | null;
  videoUrl?: string | null;
  duration?: number;
  mentions?: string[];
  hashtags?: string[];
  likeCount: number;
  commentCount: number;
  saveCount?: number;
  shareCount?: number;
  likedByViewer: boolean;
  savedByViewer?: boolean;
  viaBotId?: string | null;
  viaBotName?: string | null;
  createdAt: string;
  updatedAt?: string | null;
  author: PostAuthor;
  recommendationReason?: string;
  reasonLabel?: string | null;
}

export interface TrendingHashtag {
  tag: string;
  postCount: number;
}

export interface UserFollowItem {
  userId: string;
  username: string;
  name: string | null;
  avatarUrl: string | null;
  verified?: boolean;
  isPrivate?: boolean;
  followerCount?: number;
  isFollowingViewer: boolean;
  isFollowedByViewer?: boolean;
}

export interface PresignedUploadSlot {
  uploadUrl: string;
  fields?: Record<string, string>;
  objectKey: string;
  expiresAt?: string;
  maxBytes?: number;
  method?: string;
  headers?: Record<string, string>;
}

export interface ConfirmUploadResponse {
  key?: string;
  objectKey?: string;
  verified?: boolean;
  url: string;
}

export interface SessionDevice {
  browser?: string;
  os?: string;
  deviceType?: 'desktop' | 'mobile' | 'tablet' | 'bot' | 'unknown';
  raw?: string;
}

export interface SessionInfo {
  sessionId: string;
  device: SessionDevice;
  ip: string | null;
  createdAt: string;
  lastActiveAt: string | null;
  expiresAt: string;
  isCurrent: boolean;
}

export interface ApiErrorPayload {
  error?: {
    code?: string;
    message?: string;
    details?: unknown;
  };
  message?: string;
  code?: string;
}

export type StoryMediaType = 'image' | 'video';

export interface StoryItem {
  id: string;
  authorId: string;
  mediaUrl: string;
  mediaType: StoryMediaType;
  thumbnailUrl?: string | null;
  duration: number;
  caption: string | null;
  viewedByMe: boolean;
  viewerCount?: number;
  createdAt: string;
  expiresAt: string;
}

export interface StoryGroup {
  userId: string;
  username: string;
  name: string | null;
  avatarUrl: string | null;
  verified?: boolean;
  isMine: boolean;
  stories: StoryItem[];
  hasUnviewed: boolean;
}

export interface StoriesFeedResponse {
  groups: StoryGroup[];
}

export interface StoryViewerItem {
  userId: string;
  username: string;
  name: string | null;
  avatarUrl: string | null;
  verified?: boolean;
  viewedAt: string;
}

export interface StoryViewersResponse {
  storyId?: string;
  viewerCount: number;
  viewers: StoryViewerItem[];
}

export interface SimilarContentItem {
  contentType: 'post' | 'reel';
  content: Post & {
    caption?: string | null;
    videoUrl?: string;
    thumbnailUrl?: string | null;
    duration?: number;
  };
  score: number;
  reason?: string;
}

export interface RecommendationFeedItem {
  contentType: 'post' | 'reel';
  content: Post & {
    caption?: string | null;
    videoUrl?: string;
    thumbnailUrl?: string | null;
    duration?: number;
    likedByMe?: boolean;
  };
  score: number;
  reason?: string;
  reasonLabel?: string | null;
}

export interface RecommendedFeedResponse {
  data: Post[];
  hasMore: boolean;
  cursor: string | null;
  isColdStart: boolean;
}

export interface ReelAuthor {
  userId: string;
  username: string;
  name: string | null;
  avatarUrl: string | null;
  verified?: boolean;
  isFollowing: boolean;
}

export interface ReelItem {
  id: string;
  authorId: string;
  caption: string | null;
  videoUrl: string;
  thumbnailUrl: string | null;
  duration: number;
  viewCount: number;
  likeCount: number;
  commentCount: number;
  saveCount?: number;
  shareCount?: number;
  likedByMe: boolean;
  savedByViewer?: boolean;
  viaBotId?: string | null;
  viaBotName?: string | null;
  createdAt: string;
  updatedAt: string;
  author: ReelAuthor;
}

export interface ReelsFeedResponse {
  items: ReelItem[];
  nextCursor: string | null;
}

export interface ExploreSuggestionItem {
  userId: string;
  username: string;
  name: string | null;
  avatarUrl: string | null;
  verified?: boolean;
  followerCount: number;
  mutualFollowers?: number;
  contextLabel?: string;
}

export * from './chat';
export * from './spaces';
export * from './analytics';

export interface IncomingFollowRequestItem {
  id: string;
  requester: {
    userId: string;
    username: string;
    name: string | null;
    avatarUrl: string | null;
    verified?: boolean;
  };
  createdAt: string;
}

export interface OutgoingFollowRequestItem {
  id: string;
  recipient: {
    userId: string;
    username: string;
    name: string | null;
    avatarUrl: string | null;
    verified?: boolean;
  };
  createdAt: string;
}

export interface FollowedHashtagItem {
  tag: string;
  followerCount: number;
  followedAt: string;
  banned: boolean;
}

export type VerificationCategory =
  | 'creator'
  | 'brand'
  | 'public_figure'
  | 'journalist'
  | 'government'
  | 'other';

export interface VerificationStatusResponse {
  verified: boolean;
  category: string | null;
  verifiedAt: string | null;
  pendingRequest: {
    id: string;
    category: VerificationCategory;
    createdAt: string;
  } | null;
  lastRejection: {
    reason: string;
    reviewedAt: string;
    canRetryAt: string;
  } | null;
}

export interface ReportScheduleItem {
  id: string;
  scheduleType: 'weekly' | 'monthly';
  dayOfWeek?: string;
  dayOfMonth?: number;
  timeOfDay: string;
  timezone: string;
  email: string;
  active: boolean;
  lastSentAt?: string | null;
}

export interface MetaResponse {
  languages: Array<{ code: string; name: string }>;
  defaultLanguage: string;
}

export interface UserProfileStats {
  postCount: number;
  reelCount: number;
  followerCount: number;
  followingCount: number;
  totalLikesReceived: number;
}

export interface ProfileLocationData {
  lat: number;
  lng: number;
  city?: string | null;
  country?: string | null;
  updatedAt?: string;
}


