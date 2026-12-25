export type ConversationKind = 'direct' | 'group' | 'channel';
export type EncryptionStatus = 'encrypted' | 'partial' | 'plaintext';
export type MessageStatus = 'sending' | 'sent' | 'delivered' | 'read' | 'failed';

export interface PublicUserSummary {
  userId: string;
  username: string;
  name: string | null;
  avatarUrl: string | null;
  verified?: boolean;
  verificationCategory?: string | null;
  isPrivate?: boolean;
}

export interface MessageSummary {
  id: string;
  body: string;
  senderId: string;
  createdAt: string;
  encrypted?: boolean;
  encryptionStatus?: EncryptionStatus;
  isBot?: boolean;
  botName?: string | null;
  botAvatarUrl?: string | null;
  ephemeral?: boolean;
  cards?: Array<Record<string, unknown>>;
  panels?: Array<Record<string, unknown>>;
  embeds?: Array<Record<string, unknown>>;
  components?: Array<Record<string, unknown>>;
  interactionId?: string | null;
  fileKey?: string | null;
  fileSize?: number | null;
  mimeType?: string | null;
  isEncrypted?: boolean;
}

export interface Conversation {
  id: string;
  kind: ConversationKind;
  peerUserId?: string;
  name?: string;
  ownerId?: string;
  memberCount?: number;
  unreadCount: number;
  lastMessage: MessageSummary | null;
  lastMessageAt: string | null;
  peerProfile?: PublicUserSummary | null;
  requestState?: 'active' | 'pending' | 'rejected' | null;
  request_state?: 'active' | 'pending' | 'rejected' | null;
  isPending?: boolean;
  senderId?: string;
  createdAt?: string;
  encryptionLocked?: boolean;
  encryption_locked?: boolean;
}

export interface ReactionSummary {
  emoji: string;
  count: number;
  userIds: string[];
  stickerId?: string;
  stickerUrl?: string;
  stickerName?: string;
}

export interface MessagePreview {
  id: string;
  body: string;
  senderId: string;
  createdAt: string;
  deleted: boolean;
}

export interface ForwardedFromInfo {
  senderId: string;
  messageId?: string;
  conversationId?: string;
}

export interface ThreadSummary {
  threadConversationId: string;
  messageCount: number;
  lastMessageAt: string;
  archivedAt: string | null;
  participantIds: string[];
}

export interface ChatMessage {
  id: string;
  conversationId: string;
  senderId: string;
  body: string;
  createdAt: string;
  editedAt: string | null;
  deleted: boolean;
  status?: MessageStatus;
  clientId?: string;
  senderProfile?: PublicUserSummary | null;
  reactions?: ReactionSummary[];
  replyToId?: string | null;
  replyTo?: MessagePreview | null;
  forwardedFrom?: ForwardedFromInfo | null;
  kind?: string | null;
  mentions?: string[];
  pinnedAt?: string | null;
  pinnedBy?: string | null;
  threadSummary?: ThreadSummary | null;
  encrypted?: boolean;
  encryptionStatus?: EncryptionStatus;
  isBot?: boolean;
  botName?: string | null;
  botAvatarUrl?: string | null;
  ephemeral?: boolean;
  cards?: Array<Record<string, unknown>>;
  panels?: Array<Record<string, unknown>>;
  embeds?: Array<Record<string, unknown>>;
  components?: Array<Record<string, unknown>>;
  interactionId?: string | null;
  fileKey?: string | null;
  fileSize?: number | null;
  mimeType?: string | null;
  isEncrypted?: boolean;
}

export interface SpaceThread {
  threadConversationId: string;
  parentConversationId: string;
  parentMessageId: string | null;
  createdBy: string;
  author: (PublicUserSummary & { verified: boolean }) | null;
  createdAt: string;
  lastMessageAt: string;
  archivedAt: string | null;
  messageCount: number;
  title: string | null;
  tags?: string[];
  starterMessage?: {
    id: string;
    body: string;
    createdAt: string;
    deleted?: boolean;
  } | null;
}

export interface ConversationMember {
  userId: string;
  joinedAt: string;
  role: 'owner' | 'admin' | 'member';
  profile?: PublicUserSummary | null;
}

export interface ConversationInvite {
  code: string;
  url: string;
  createdBy: string;
  createdAt: string;
  expiresAt: string | null;
  maxUses: number | null;
  uses: number;
}

export interface MuteState {
  calls: boolean;
  messages: boolean;
  until?: string | null;
}

export interface UserRelationship {
  blocked: boolean;
  mute?: MuteState;
  muted?: MuteState;
}

export interface StarredMessage {
  userId: string;
  starredAt: string;
  conversationId: string;
  messageId: string;
  message: ChatMessage | null;
}

export interface MentionItem {
  conversationId: string;
  messageId: string;
  body: string;
  senderId: string;
  spaceId?: string | null;
  channelId?: string | null;
  isRead?: boolean;
  sender: {
    userId: string;
    username: string;
    name: string | null;
    avatarUrl: string | null;
    verified: boolean;
  };
  conversationPreview: {
    kind: string;
    name: string | null;
    peerName: string | null;
    avatarUrl: string | null;
  };
  createdAt: string;
}

export interface MentionsResponse {
  data: MentionItem[];
  hasMore: boolean;
  unreadCount?: number;
}

export interface SearchMessageResult {
  id: string;
  conversationId: string;
  senderId: string;
  body: string;
  highlightedBody?: string;
  createdAt: string;
}

export interface MessageTranslationResult {
  translatedText: string;
  detectedLang: string;
  sourceLang: string;
  targetLang: string;
  fromCache: boolean;
}

export interface StickerItem {
  id: string;
  packId: string;
  name: string;
  fileKey: string;
  fileUrl: string;
  format: 'webp' | 'gif' | 'apng' | 'png';
  width: number;
  height: number;
  sizeBytes: number;
  createdAt: string;
}

export interface StickerPack {
  id: string;
  ownerId: string;
  ownerType: 'user' | 'space';
  spaceId: string | null;
  name: string;
  description?: string;
  coverStickerKey: string;
  coverStickerUrl: string;
  isPublic: boolean;
  shareCode?: string | null;
  usageCount: number;
  installCount?: number;
  isSaved?: boolean;
  isOwner?: boolean;
  stickerCount?: number;
  stickers?: StickerItem[];
  createdAt: string;
  updatedAt: string;
}

export interface StickerInspectInfo {
  sticker: StickerItem;
  pack: StickerPack;
  canUse: boolean;
  canSavePack: boolean;
  canSharePack: boolean;
  isOwner: boolean;
  isSaved: boolean;
  isFavorited: boolean;
}

export interface FavoriteStickerEntry {
  sticker: StickerItem;
  pack: {
    id: string;
    name: string;
    isPublic: boolean;
    shareCode: string | null;
  };
}

export interface StickerMessagePayload {
  stickerId: string;
  packId: string;
  fileUrl: string;
  name: string;
  format: string;
  width?: number;
  height?: number;
}

export interface LocationMessagePayload {
  shareId: string;
  lat: number;
  lng: number;
  label?: string;
  address?: string;
  mode?: 'static' | 'live';
  expiresAt?: string;
}
