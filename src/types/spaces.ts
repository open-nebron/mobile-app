export type SpaceVisibility = 'public' | 'unlisted' | 'private' | 'open';
export type SpaceChannelKind = 'text' | 'voice' | 'announcement' | 'forum';
export type SpaceTemplateId = 'gaming' | 'community' | 'study' | 'team';
export type MuteDuration = 'hour' | '8hours' | 'week' | 'forever' | null;

export interface SpaceTemplatePreview {
  id: SpaceTemplateId;
  label: string;
  description: string;
  channels: string[];
}

export const SPACE_TEMPLATE_CATALOG: SpaceTemplatePreview[] = [
  {
    id: 'gaming',
    label: 'Gaming Squad',
    description: 'Squad comms, highlights, announcements, and voice lobbies.',
    channels: ['#general', '#announcements', '#clips', '#memes'],
  },
  {
    id: 'community',
    label: 'Community Hub',
    description: 'Introductions, announcements, casual hangouts.',
    channels: ['#general', '#introductions', '#announcements', '#random'],
  },
  {
    id: 'study',
    label: 'Study Group',
    description: 'Resources, Q&A discussions, and study channels.',
    channels: ['#general', '#resources', '#questions'],
  },
  {
    id: 'team',
    label: 'Project Team',
    description: 'Releases, daily async standups, and team leads.',
    channels: ['#general', '#announcements', '#standup'],
  },
];

export interface SpaceMutesResponse {
  spaceMutedUntil: string | null;
  spaceMuted: boolean;
  channelMutes: Array<{ channelId: string; mutedUntil: string | null }>;
}

export interface SpaceJoinRequest {
  id: string;
  spaceId: string;
  userId: string;
  user?: {
    userId: string;
    username: string | null;
    name: string | null;
    avatarUrl: string | null;
    verified: boolean;
  };
  status: 'pending' | 'accepted' | 'rejected';
  createdAt: string;
}

export interface SpaceCategory {
  id: string;
  spaceId: string;
  name: string;
  position: number;
  createdAt: string;
}

export interface ChannelPermissionOverride {
  targetType: 'role' | 'member';
  targetId: string;
  allow: string;
  deny: string;
}

export interface SpaceChannel {
  id: string;
  spaceId: string;
  categoryId: string | null;
  kind: SpaceChannelKind;
  name: string;
  topic: string | null;
  position: number;
  slowModeSeconds?: number;
  icon?: string | null;
  iconColor?: string | null;
  conversationId: string | null;
  permissionOverrides: ChannelPermissionOverride[];
  createdAt: string;
  updatedAt: string;
}

export interface SpaceRole {
  id: string;
  spaceId: string;
  name: string;
  color: string | null;
  position: number;
  permissions: string;
  isDefault: boolean;
  isManaged: boolean;
  createdAt: string;
}

export interface MemberRoleSummary {
  id: string;
  name: string;
  color: string | null;
  position: number;
}

export interface Space {
  id: string;
  name: string;
  iconKey: string | null;
  bannerKey: string | null;
  iconUrl?: string | null;
  bannerUrl?: string | null;
  description: string | null;
  visibility?: SpaceVisibility;
  category?: string | null;
  verified?: boolean;
  ownerId: string;
  memberCount: number;
  defaultRoleId: string;
  afkChannelId?: string | null;
  afkTimeoutSeconds?: number;
  welcomeScreen?: {
    enabled: boolean;
    title?: string;
    description?: string;
    channels?: Array<{ channelId: string; description: string }>;
  } | null;
  encryptionEnabled?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface DiscoverSpaceItem {
  id: string;
  name: string;
  description: string | null;
  iconUrl: string | null;
  bannerUrl: string | null;
  memberCount: number;
  onlineCount: number;
  verified: boolean;
  category: string | null;
  visibility: SpaceVisibility;
  joined: boolean;
  pendingRequest?: boolean;
}

export interface SpaceMember {
  userId: string;
  spaceId: string;
  username?: string | null;
  name?: string | null;
  avatarUrl?: string | null;
  verified?: boolean;
  isPrivate?: boolean;
  roles: MemberRoleSummary[] | string[];
  roleIds?: string[];
  topRole?: MemberRoleSummary | null;
  online?: boolean;
  nickname: string | null;
  joinedAt: string;
  timeoutUntil: string | null;
  isOwner: boolean;
}

export interface SpaceCreateResponse {
  space: Space;
  categories: SpaceCategory[];
  channels: SpaceChannel[];
  roles: SpaceRole[];
  myPermissions: string;
}

export interface SpaceDetailResponse {
  space: Space;
  categories: SpaceCategory[];
  channels: SpaceChannel[];
  roles: SpaceRole[];
  myRoles: SpaceRole[];
  myPermissions: string;
  isOwner: boolean;
}

export interface SpaceMembersResponse {
  data?: SpaceMember[];
  members: SpaceMember[];
  hasMore?: boolean;
  nextCursor: string | null;
}

export interface SpaceInvite {
  code: string;
  url?: string;
  spaceId: string;
  createdBy: string;
  maxUses: number | null;
  uses: number;
  expiresAt: string | null;
  revokedAt: string | null;
  createdAt: string;
}

export interface SpacePermissionsResponse {
  userId: string;
  spaceId: string;
  channelId?: string;
  isMember: boolean;
  isOwner: boolean;
  permissions: string;
}

export interface SpaceUnreadResponse {
  channels: Array<{
    channelId: string;
    conversationId: string;
    unreadCount: number;
    hasMention: boolean;
    lastMessageAt: string | null;
  }>;
  spaceUnreadCount: number;
  spaceHasMention: boolean;
}

export interface SpaceBan {
  spaceId: string;
  userId: string;
  bannedBy: string;
  reason: string | null;
  createdAt: string;
}

export interface SpaceAuditLogEntry {
  id: string;
  actor: {
    userId: string;
    username: string | null;
    name: string | null;
    avatarUrl: string | null;
    verified: boolean;
  };
  action: string;
  target: string;
  createdAt: string;
}

export interface SpaceAnalyticsResponse {
  memberGrowth: Array<{ date: string; total: number; joined: number; left: number }>;
  messageActivity: Array<{ date: string; count: number }>;
  channelBreakdown: Array<{
    channelId: string;
    name: string;
    messageCount: number;
    uniqueAuthors: number;
  }>;
  voiceMinutes: Array<{ date: string; minutes: number }>;
  peakHours: Array<{ hour: number; avgActive: number }>;
}

export interface SpaceCustomEmoji {
  id: string;
  spaceId: string;
  name: string;
  imageKey: string;
  imageUrl: string;
  uploadedBy: string;
  createdAt: string;
}
