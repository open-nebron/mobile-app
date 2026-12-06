export type ConversationKind = 'direct' | 'group' | 'channel';
export type EncryptionStatus = 'encrypted' | 'partial' | 'plaintext';
export type MessageStatus = 'sending' | 'sent' | 'delivered' | 'read' | 'failed';

export interface PublicUserSummary {
  userId: string;
  username: string;
  name: string | null;
  avatarUrl: string | null;
  verified?: boolean;
  isPrivate?: boolean;
}

export interface MessageSummary {
  id: string;
  body: string;
  senderId: string;
  createdAt: string;
  encrypted?: boolean;
  encryptionStatus?: EncryptionStatus;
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
}

export interface ReactionSummary {
  emoji: string;
  count: number;
  userIds: string[];
}

export interface MessagePreview {
  id: string;
  body: string;
  senderId: string;
  createdAt: string;
  deleted: boolean;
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
  kind?: string | null;
  mentions?: string[];
  pinnedAt?: string | null;
  threadSummary?: ThreadSummary | null;
  encrypted?: boolean;
  encryptionStatus?: EncryptionStatus;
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
