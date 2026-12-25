import * as React from 'react';
import { Image, Linking, Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import {
  getLocalCachedMediaUri,
  getLocalCachedMediaUriIfExists,
  getMediaDownloadUrl,
  registerMobileMediaKey,
} from '@/lib/chat-media';
import {
  Bot,
  ChevronDown,
  ExternalLink,
  EyeOff,
  FileText,
  Hash,
  LogOut,
  MapPin,
  Phone,
  Pin,
  Play,
  Shield,
  UserMinus,
  UserPlus,
  Video,
  X,
} from 'lucide-react-native';
import { useToast } from '@/components/ui/Toast';
import {
  normalizeEmbedColor,
  parseBotMessagePayload,
  sendBotInteraction,
  type BotActionRow,
  type BotButtonComponent,
  type BotComponentItem,
  type BotEmbed,
  type BotSelectComponent,
} from '@/lib/bot-interactions-api';
import { profileApi } from '@/lib/profile-api';
import { normalizeMediaUrl } from '@/lib/server-config';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import { MediaViewer } from './MediaViewer';
import { AudioPlayer } from './AudioPlayer';
import { NebronRichLinkCard } from './NebronRichLinkCard';
import { ReelThumbnailPreview } from '@/components/reels/ReelThumbnailPreview';
import { useAppTheme } from '@/lib/theme';
import { formatCallDuration } from '@/lib/voice-api';
import { useCallStore } from '@/stores/call-store';

function extractMobileFilename(fileKey: string): string {
  const parts = fileKey.split('/');
  return parts[parts.length - 1] || 'attachment';
}

function formatMobileFileSize(bytes?: number | null): string {
  if (!bytes || !Number.isFinite(bytes) || bytes <= 0) return '';
  if (bytes >= 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}
import { parseNebronLink, type NebronLinkTarget } from '@/lib/share-utils';
import { useChatPrefsStore } from '@/stores/chat-store';
import { useServerStore } from '@/stores/server-store';
import {
  parseLocationMessageBody,
  parseStickerMessageBody,
  replaceEmojiShortcodes,
} from '@/lib/chat-markdown';
import type { ChatMessage, StickerMessagePayload } from '@/types/chat';

interface Props {
  message: ChatMessage;
  isSelf: boolean;
  peerId?: string | null;
  highlightQuery?: string;
  onStickerPress?: (sticker: StickerMessagePayload) => void;
  onStickerLongPress?: (sticker: StickerMessagePayload) => void;
  showBotHeader?: boolean;
}

type InlinePiece =
  | { type: 'text'; text: string }
  | { type: 'bold'; text: string }
  | { type: 'italic'; text: string }
  | { type: 'strike'; text: string }
  | { type: 'code'; text: string }
  | { type: 'url'; url: string }
  | { type: 'mention'; username: string; raw: string }
  | { type: 'hashtag'; tag: string; raw: string };

const INLINE_RE =
  /(`[^`\n]+`|\*\*[^*\n]+\*\*|~~[^~\n]+~~|\*[^*\n]+\*|https?:\/\/[^\s<>()]+|@[a-zA-Z0-9_]{1,30}|#[a-zA-Z0-9_]{1,40})/g;

function tokenizeInline(line: string): InlinePiece[] {
  const out: InlinePiece[] = [];
  let cursor = 0;
  INLINE_RE.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = INLINE_RE.exec(line)) !== null) {
    if (match.index > cursor) {
      out.push({ type: 'text', text: line.slice(cursor, match.index) });
    }
    const token = match[0];
    if (token.startsWith('`') && token.endsWith('`') && token.length >= 2) {
      out.push({ type: 'code', text: token.slice(1, -1) });
    } else if (token.startsWith('**') && token.endsWith('**') && token.length >= 4) {
      out.push({ type: 'bold', text: token.slice(2, -2) });
    } else if (token.startsWith('~~') && token.endsWith('~~') && token.length >= 4) {
      out.push({ type: 'strike', text: token.slice(2, -2) });
    } else if (token.startsWith('*') && token.endsWith('*') && token.length >= 2) {
      out.push({ type: 'italic', text: token.slice(1, -1) });
    } else if (token.startsWith('http://') || token.startsWith('https://')) {
      const cleanUrl = token.replace(/[.,!?;:'")\]}>]+$/, '');
      out.push({ type: 'url', url: cleanUrl });
      if (cleanUrl.length < token.length) {
        out.push({ type: 'text', text: token.slice(cleanUrl.length) });
      }
    } else if (token.startsWith('@')) {
      out.push({ type: 'mention', username: token.slice(1), raw: token });
    } else if (token.startsWith('#')) {
      out.push({ type: 'hashtag', tag: token.slice(1), raw: token });
    }
    cursor = match.index + token.length;
  }
  if (cursor < line.length) {
    out.push({ type: 'text', text: line.slice(cursor) });
  }
  return out;
}

function InlineMarkdownText({
  text,
  className,
}: {
  text: string;
  className: string;
}) {
  const pieces = React.useMemo(() => tokenizeInline(text), [text]);
  return (
    <Text className={className}>
      {pieces.map((p, idx) => {
        if (p.type === 'bold') {
          return (
            <Text key={idx} className="font-bold">
              {p.text}
            </Text>
          );
        }
        if (p.type === 'italic') {
          return (
            <Text key={idx} className="italic">
              {p.text}
            </Text>
          );
        }
        if (p.type === 'strike') {
          return (
            <Text key={idx} className="line-through opacity-75">
              {p.text}
            </Text>
          );
        }
        if (p.type === 'code') {
          return (
            <Text
              key={idx}
              className="font-mono text-[11px] bg-zinc-200/80 dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 rounded px-1"
            >
              {p.text}
            </Text>
          );
        }
        if (p.type === 'url') {
          return (
            <Text
              key={idx}
              onPress={() => Linking.openURL(p.url).catch(() => undefined)}
              className="text-blue-400 underline"
            >
              {p.url}
            </Text>
          );
        }
        if (p.type === 'mention' || p.type === 'hashtag') {
          return (
            <Text key={idx} className="text-blue-400 font-medium">
              {p.raw}
            </Text>
          );
        }
        return <React.Fragment key={idx}>{p.text}</React.Fragment>;
      })}
    </Text>
  );
}

function HighlightedText({
  text,
  query,
  baseClass,
}: {
  text: string;
  query?: string;
  baseClass: string;
}) {
  const q = query?.trim();
  if (!q) return <Text className={baseClass}>{text}</Text>;
  const lower = text.toLowerCase();
  const qLower = q.toLowerCase();
  const idx = lower.indexOf(qLower);
  if (idx === -1) return <Text className={baseClass}>{text}</Text>;
  return (
    <Text className={baseClass}>
      {text.slice(0, idx)}
      <Text className="bg-amber-400 text-zinc-950 font-bold">
        {text.slice(idx, idx + q.length)}
      </Text>
      {text.slice(idx + q.length)}
    </Text>
  );
}

function MobileCachedMediaAttachment({ message }: { message: ChatMessage }) {
  const [mediaUri, setMediaUri] = React.useState<string | null>(null);
  const [loading, setLoading] = React.useState(false);
  const [openingVideo, setOpeningVideo] = React.useState(false);
  const [viewerOpen, setViewerOpen] = React.useState(false);

  const isImage = Boolean(message.mimeType?.startsWith('image/'));
  const isVideo = Boolean(message.mimeType?.startsWith('video/'));
  const isAudio = Boolean(message.mimeType?.startsWith('audio/'));

  React.useEffect(() => {
    if (!message.fileKey) return;
    registerMobileMediaKey(message.id, message.fileKey);
    // Videos and documents are lazy: never download the full file just to render the message list.
    if (isVideo || (!isImage && !isAudio)) {
      return;
    }
    let active = true;
    setLoading(true);
    getLocalCachedMediaUriIfExists(message.fileKey)
      .then((local) => local ?? getMediaDownloadUrl(message.fileKey!))
      .then((uri) => {
        if (active) setMediaUri(uri);
      })
      .catch(() => undefined)
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [message.id, message.fileKey, isImage, isVideo, isAudio]);

  if (!message.fileKey) return null;

  const sizeLabel = formatMobileFileSize(message.fileSize);

  if (isVideo) {
    const handleOpenVideo = async () => {
      if (openingVideo || !message.fileKey) return;
      if (mediaUri) {
        setViewerOpen(true);
        return;
      }
      setOpeningVideo(true);
      try {
        const local = await getLocalCachedMediaUriIfExists(message.fileKey);
        const streamUri = local ?? (await getMediaDownloadUrl(message.fileKey));
        setMediaUri(streamUri);
        setViewerOpen(true);
      } catch {
        // Ignore; user can tap again to retry.
      } finally {
        setOpeningVideo(false);
      }
    };

    return (
      <>
        <Pressable
          onPress={() => void handleOpenVideo()}
          className="w-64 h-40 rounded-xl overflow-hidden bg-zinc-900 mb-1 active:opacity-90 border border-white/10"
        >
          <View className="flex-1 items-center justify-center bg-zinc-900">
            <View className="w-12 h-12 rounded-full bg-white/15 border border-white/25 items-center justify-center">
              <Play size={22} color="#ffffff" fill="#ffffff" />
            </View>
            <Text className="text-[11px] font-medium text-white/75 mt-2">
              {openingVideo ? 'Opening stream…' : 'Tap to stream'}
            </Text>
          </View>
          <View className="absolute bottom-2 left-2 px-2 py-0.5 rounded-full bg-black/75 flex-row items-center gap-1">
            <Video size={11} color="#e4e4e7" />
            <Text className="font-mono text-[10px] text-zinc-100">
              {sizeLabel ? `Video · ${sizeLabel}` : 'Video'}
            </Text>
          </View>
        </Pressable>
        <MediaViewer
          visible={viewerOpen}
          uri={mediaUri}
          mimeType={message.mimeType}
          onClose={() => setViewerOpen(false)}
        />
      </>
    );
  }

  if (isImage) {
    if (loading && !mediaUri) {
      return (
        <View className="w-56 h-56 rounded-xl mb-1 bg-zinc-200 dark:bg-zinc-800 items-center justify-center">
          <Text className="text-xs text-zinc-500">Loading image…</Text>
        </View>
      );
    }
    if (!mediaUri) {
      return (
        <Text className="text-xs text-zinc-500 py-1">Image unavailable</Text>
      );
    }
    return (
      <>
        <Pressable onPress={() => setViewerOpen(true)}>
          <Image
            source={{ uri: mediaUri }}
            className="w-56 h-56 rounded-xl mb-1"
            resizeMode="cover"
          />
        </Pressable>
        <MediaViewer
          visible={viewerOpen}
          uri={mediaUri}
          mimeType={message.mimeType}
          onClose={() => setViewerOpen(false)}
        />
      </>
    );
  }

  if (isAudio) {
    if (loading && !mediaUri) {
      return (
        <Text className="text-xs text-zinc-500 py-1">Loading audio…</Text>
      );
    }
    if (!mediaUri) {
      return (
        <Text className="text-xs text-zinc-500 py-1">Audio unavailable</Text>
      );
    }
    return <AudioPlayer uri={mediaUri} />;
  }

  const filename = extractMobileFilename(message.fileKey);
  const isPdf =
    message.mimeType === 'application/pdf' ||
    filename.toLowerCase().endsWith('.pdf');

  const handleOpenDocument = async () => {
    const localUri = await getLocalCachedMediaUri(message.fileKey!);
    const baseDir = FileSystem.cacheDirectory ?? FileSystem.documentDirectory;
    if (!baseDir) {
      await Linking.openURL(localUri);
      return;
    }
    const safeName = filename.replace(/[^a-zA-Z0-9._-]/g, '_');
    const tempUri = `${baseDir}share-${Date.now()}-${safeName}`;
    try {
      await FileSystem.copyAsync({ from: localUri, to: tempUri });
      const available = await Sharing.isAvailableAsync();
      if (available) {
        await Sharing.shareAsync(tempUri, {
          mimeType: isPdf ? 'application/pdf' : message.mimeType || undefined,
        });
      } else {
        await Linking.openURL(localUri);
      }
    } finally {
      await FileSystem.deleteAsync(tempUri, { idempotent: true }).catch(() => {});
    }
  };

  return (
    <Pressable
      onPress={() => void handleOpenDocument()}
      className="flex-row items-center gap-2.5 rounded-xl bg-zinc-200/70 dark:bg-zinc-800 px-3 py-2.5 mb-1 max-w-[260px]"
    >
      <FileText size={18} color={isPdf ? '#ef4444' : '#71717a'} />
      <View className="flex-1 min-w-0">
        <Text
          numberOfLines={1}
          className="text-xs font-medium text-zinc-900 dark:text-zinc-100"
        >
          {filename}
        </Text>
        {sizeLabel ? (
          <Text className="text-[11px] text-zinc-500">
            {isPdf ? `PDF · ${sizeLabel}` : sizeLabel}
          </Text>
        ) : null}
      </View>
    </Pressable>
  );
}

export function MessageRichBody({
  message,
  isSelf,
  peerId,
  highlightQuery,
  onStickerPress,
  onStickerLongPress,
  showBotHeader = true,
}: Props) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const { palette, shared } = useAppTheme();
  const serverConfig = useServerStore((s) => s.config);
  const [busyCustomId, setBusyCustomId] = React.useState<string | null>(null);
  const [activeSelect, setActiveSelect] = React.useState<BotSelectComponent | null>(null);

  if (message.deleted) {
    return (
      <Text
        className={`text-xs italic opacity-70 ${
          isSelf ? 'text-white dark:text-zinc-950' : 'text-zinc-600 dark:text-zinc-400'
        }`}
      >
        Message deleted
      </Text>
    );
  }

  if (message.fileKey) {
    return (
      <View>
        <MobileCachedMediaAttachment message={message} />
        {message.body ? (
          <Text
            className={`text-sm ${
              isSelf ? 'text-white dark:text-zinc-950' : 'text-zinc-900 dark:text-zinc-100'
            }`}
          >
            {message.body}
          </Text>
        ) : null}
      </View>
    );
  }

  if (message.encrypted && (!message.body || message.body === '[Encrypted message]')) {
    return (
      <Text
        className={`text-xs italic opacity-80 ${
          isSelf ? 'text-white dark:text-zinc-950' : 'text-zinc-600 dark:text-zinc-400'
        }`}
      >
        Encrypted message (created on another device)
      </Text>
    );
  }

  if (message.kind === 'system') {
    let text = message.body || 'System event';
    let Icon = Hash;
    let color = '#71717a';
    try {
      const parsed = JSON.parse(message.body) as {
        type?: string;
        data?: Record<string, string | undefined>;
      };
      const d = parsed?.data || {};
      switch (parsed?.type) {
        case 'member_joined':
          Icon = UserPlus;
          color = '#10b981';
          text = `${d.name || 'Member'} joined.`;
          break;
        case 'member_left':
          Icon = LogOut;
          text = `${d.name || 'Member'} left.`;
          break;
        case 'member_kicked':
          Icon = UserMinus;
          color = '#f59e0b';
          text = `${d.name || 'Member'} was kicked by ${d.adminName || 'an admin'}.`;
          break;
        case 'role_changed':
          Icon = Shield;
          color = '#818cf8';
          text = `${d.name || 'Member'} was given @${(d.roleName || 'role').replace(/^@/, '')}.`;
          break;
        case 'channel_created':
          Icon = Hash;
          text = `${d.adminName || 'Admin'} created #${d.name || 'channel'}.`;
          break;
        case 'pin_added':
          Icon = Pin;
          color = '#f59e0b';
          text = `${d.adminName || 'Moderator'} pinned a message.`;
          break;
      }
    } catch {
      // Fallback to raw system body
    }
    return (
      <View className="flex-row items-center gap-1.5 py-0.5">
        <Icon size={13} color={color} />
        <Text className="text-xs text-zinc-500">{text}</Text>
      </View>
    );
  }

  if (message.kind === 'call_invite') {
    let mode: 'audio' | 'video' = 'audio';
    let statusText = 'Voice Call Invite';
    let isMissed = false;
    let targetPeerId = peerId || (!isSelf ? message.senderId : undefined);
    try {
      const parsed = JSON.parse(message.body) as {
        mode?: string;
        status?: string;
        durationSeconds?: number;
        callerId?: string;
        calleeId?: string;
      };
      mode = parsed.mode === 'video' ? 'video' : 'audio';
      if (!targetPeerId) {
        targetPeerId = isSelf ? parsed.calleeId : parsed.callerId;
      }
      if (parsed.status === 'missed' || parsed.status === 'timed_out') {
        isMissed = true;
        statusText = 'Missed';
      } else if (typeof parsed.durationSeconds === 'number' && parsed.durationSeconds > 0) {
        statusText = `Ended · ${formatCallDuration(parsed.durationSeconds)}`;
      } else if (parsed.status === 'ended') {
        statusText = 'Ended';
      } else {
        statusText = mode === 'video' ? 'Video Call Invite' : 'Voice Call Invite';
      }
    } catch {
      // keep default
    }

    const handleCallBack = async () => {
      if (!targetPeerId) {
        showToast('Call Unavailable', 'Open a 1:1 chat to call back.', 'error');
        return;
      }
      try {
        await useCallStore.getState().startDirectCall(targetPeerId, mode);
      } catch (err) {
        showToast(
          'Call Failed',
          err instanceof Error ? err.message : 'Could not start call.',
          'error'
        );
      }
    };

    return (
      <View className="w-72 rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container-low px-3 py-2.5 flex-row items-center justify-between gap-3">
        <View className="flex-row items-center gap-2.5 flex-1 min-w-0">
          <View className="w-9 h-9 rounded-full bg-light-surface-container dark:bg-dark-surface-container items-center justify-center">
            {mode === 'video' ? (
              <Video size={17} color={isMissed ? palette.error : shared.storyUnviewed} />
            ) : (
              <Phone size={17} color={isMissed ? palette.error : shared.storyUnviewed} />
            )}
          </View>
          <View className="flex-1 min-w-0">
            <Text className="text-sm font-semibold text-light-on-surface dark:text-dark-on-surface">
              {mode === 'video' ? 'Video Call' : 'Voice Call'}
            </Text>
            <Text
              style={isMissed ? { color: palette.error } : undefined}
              className={`font-mono text-xs mt-0.5 ${
                isMissed
                  ? ''
                  : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
              }`}
              numberOfLines={1}
            >
              {statusText}
            </Text>
          </View>
        </View>
        <Pressable
          onPress={() => void handleCallBack()}
          className="px-3 py-1.5 rounded-full bg-light-surface-container-high dark:bg-dark-surface-container-high active:opacity-80"
        >
          <Text style={{ color: shared.storyUnviewed }} className="text-xs font-semibold">
            Call Back
          </Text>
        </Pressable>
      </View>
    );
  }

  const sticker =
    message.kind === 'sticker' || message.body?.includes('"stickerId"')
      ? parseStickerMessageBody(message.body)
      : null;
  if (sticker) {
    const uri = normalizeMediaUrl(sticker.fileUrl, serverConfig);
    return (
      <Pressable
        onPress={() => onStickerPress?.(sticker)}
        onLongPress={() => onStickerLongPress?.(sticker)}
        className="items-center justify-center py-1"
      >
        <Image
          source={{ uri }}
          className="w-36 h-36 rounded-xl"
          resizeMode="contain"
        />
      </Pressable>
    );
  }

  const loc =
    message.kind === 'location' ||
    message.kind === 'location_live' ||
    message.body?.includes('"lat"')
      ? parseLocationMessageBody(message.body)
      : null;
  if (loc) {
    const mapsUrl = `https://maps.google.com/?q=${loc.lat},${loc.lng}`;
    return (
      <Pressable
        onPress={() => {
          Linking.openURL(mapsUrl).catch(() => undefined);
        }}
        className="rounded-xl border border-zinc-300/40 dark:border-zinc-700/60 bg-black/10 dark:bg-black/25 p-2.5 gap-1 min-w-[190px]"
      >
        <View className="flex-row items-center gap-1.5">
          <MapPin size={14} color="#ef4444" />
          <Text
            className={`text-xs font-semibold flex-1 ${
              isSelf ? 'text-white dark:text-zinc-950' : 'text-zinc-900 dark:text-zinc-100'
            }`}
            numberOfLines={1}
          >
            {loc.label || (message.kind === 'location_live' ? 'Live Location' : 'Shared Location')}
          </Text>
          <ExternalLink size={12} color="#71717a" />
        </View>
        {Boolean(loc.address) && (
          <Text
            className={`text-[11px] opacity-80 ${
              isSelf ? 'text-white dark:text-zinc-950' : 'text-zinc-600 dark:text-zinc-400'
            }`}
            numberOfLines={2}
          >
            {loc.address}
          </Text>
        )}
        <Text className="text-[10px] text-emerald-500 font-medium">
          {loc.lat.toFixed(4)}, {loc.lng.toFixed(4)} • Open in Maps
        </Text>
      </Pressable>
    );
  }

  const botPayload = parseBotMessagePayload(message);
  if (botPayload.isBotPayload || message.ephemeral) {
    const dismissEphemeral = () => {
      useChatPrefsStore
        .getState()
        .dismissEphemeralMessage(message.conversationId, message.id);
      queryClient.setQueryData(
        ['messages', message.conversationId],
        (old: { data?: ChatMessage[]; hasMore?: boolean } | undefined) => {
          if (!old?.data) return old;
          return { ...old, data: old.data.filter((m) => m.id !== message.id) };
        }
      );
    };

    const triggerButton = async (btn: BotButtonComponent) => {
      const customId = btn.id ?? btn.customId ?? btn.custom_id ?? '';
      if (!customId || !message.senderId) return;
      setBusyCustomId(customId);
      try {
        await sendBotInteraction({
          type: 'clickable',
          botId: message.senderId,
          conversationId: message.conversationId,
          messageId: message.id,
          id: customId,
          customId,
        });
      } catch (err: any) {
        showToast('Interaction failed', err?.message || 'Could not reach bot', 'error');
      } finally {
        setBusyCustomId(null);
      }
    };

    const triggerSelect = async (sel: BotSelectComponent, val: string) => {
      const customId = sel.id ?? sel.customId ?? sel.custom_id ?? '';
      setActiveSelect(null);
      if (!customId || !val || !message.senderId) return;
      setBusyCustomId(customId);
      try {
        await sendBotInteraction({
          type: 'dropdown',
          botId: message.senderId,
          conversationId: message.conversationId,
          messageId: message.id,
          id: customId,
          customId,
          values: [val],
        });
      } catch (err: any) {
        showToast('Selection failed', err?.message || 'Could not send selection', 'error');
      } finally {
        setBusyCustomId(null);
      }
    };

    const buttonBg = (style?: BotButtonComponent['style']) => {
      const norm = typeof style === 'string' ? style.toLowerCase() : style;
      if (norm === 'danger' || norm === 4) return 'bg-red-600 border-red-700';
      if (norm === 'secondary' || norm === 2) return 'bg-zinc-600 border-zinc-700';
      if (norm === 'link' || norm === 5) return 'bg-zinc-200 dark:bg-zinc-800 border-zinc-400 dark:border-zinc-700';
      return 'bg-indigo-600 border-indigo-700';
    };

    const buttonTextClass = (style?: BotButtonComponent['style']) => {
      const norm = typeof style === 'string' ? style.toLowerCase() : style;
      if (norm === 'link' || norm === 5) return 'text-zinc-900 dark:text-zinc-100';
      return 'text-white';
    };

    return (
      <View className="gap-2 min-w-[200px]">
        <View className="flex-row items-center justify-between gap-2">
          <View className="flex-row items-center gap-1.5 flex-wrap">
            {botPayload.isBotPayload && showBotHeader && (
              <View className="flex-row items-center gap-1 rounded bg-indigo-600 px-1.5 py-0.5">
                <Bot size={11} color="#ffffff" />
                <Text className="text-[10px] font-bold text-white uppercase">
                  {botPayload.botName ? `${botPayload.botName} [BOT]` : '[BOT]'}
                </Text>
              </View>
            )}
            {Boolean(message.ephemeral) && (
              <View className="flex-row items-center gap-1">
                <EyeOff size={11} color="#71717a" />
                <Text className="text-[10px] font-medium text-zinc-500">
                  Only you can see this
                </Text>
              </View>
            )}
          </View>
          {Boolean(message.ephemeral) && (
            <Pressable onPress={dismissEphemeral} className="flex-row items-center gap-0.5 p-0.5">
              <X size={11} color="#71717a" />
              <Text className="text-[10px] text-zinc-500">Dismiss</Text>
            </Pressable>
          )}
        </View>

        {Boolean(botPayload.text) && (
          <InlineMarkdownText
            text={botPayload.text}
            className={`text-sm leading-5 ${
              isSelf ? 'text-white dark:text-zinc-950' : 'text-zinc-900 dark:text-zinc-100'
            }`}
          />
        )}

        {botPayload.cards.map((embed: BotEmbed, idx: number) => {
          const borderColor = normalizeEmbedColor(embed.color);
          const imageUrl = typeof embed.image === 'string' ? embed.image : embed.image?.url;
          const footerText = typeof embed.footer === 'string' ? embed.footer : embed.footer?.text;
          return (
            <View
              key={idx}
              style={{ borderLeftWidth: 4, borderLeftColor: borderColor }}
              className="rounded-lg border border-zinc-300/60 dark:border-zinc-700/80 bg-zinc-50 dark:bg-zinc-900 p-2.5 gap-1.5"
            >
              {Boolean(embed.title) && (
                <Text
                  onPress={() => {
                    if (embed.url) Linking.openURL(embed.url).catch(() => undefined);
                  }}
                  className={`text-xs font-bold ${
                    embed.url ? 'text-blue-500 underline' : 'text-zinc-900 dark:text-zinc-100'
                  }`}
                >
                  {embed.title}
                </Text>
              )}
              {Boolean(embed.description) && (
                <InlineMarkdownText
                  text={embed.description || ''}
                  className="text-xs text-zinc-600 dark:text-zinc-300 leading-4"
                />
              )}
              {Array.isArray(embed.fields) && embed.fields.length > 0 && (
                <View className="flex-row flex-wrap gap-2 pt-1">
                  {embed.fields.map((field, fIdx) => (
                    <View key={fIdx} className={field.inline ? 'min-w-[44%] flex-1' : 'w-full'}>
                      <Text className="text-[11px] font-semibold text-zinc-900 dark:text-zinc-100">
                        {field.name}
                      </Text>
                      <InlineMarkdownText
                        text={field.value}
                        className="text-[11px] text-zinc-500 dark:text-zinc-400"
                      />
                    </View>
                  ))}
                </View>
              )}
              {Boolean(imageUrl) && (
                <Image
                  source={{ uri: imageUrl }}
                  className="w-full h-36 rounded-md bg-zinc-200 dark:bg-zinc-800"
                  resizeMode="cover"
                />
              )}
              {Boolean(footerText) && (
                <Text className="text-[10px] text-zinc-500 pt-1 border-t border-zinc-200 dark:border-zinc-800">
                  {footerText}
                </Text>
              )}
            </View>
          );
        })}

        {botPayload.panels.map((row: BotActionRow, rowIdx: number) => (
          <View key={rowIdx} className="flex-row flex-wrap items-center gap-1.5 pt-0.5">
            {(row.components || []).map((comp: BotComponentItem, cIdx: number) => {
              const isSel =
                comp.type === 'dropdown' ||
                comp.type === 3 ||
                comp.type === 'select' ||
                Array.isArray((comp as BotSelectComponent).options);
              if (isSel) {
                const sel = comp as BotSelectComponent;
                const cId = sel.id ?? sel.customId ?? sel.custom_id ?? `sel_${rowIdx}_${cIdx}`;
                return (
                  <Pressable
                    key={cId}
                    disabled={Boolean(sel.disabled) || busyCustomId === cId}
                    onPress={() => setActiveSelect(sel)}
                    className="flex-row items-center justify-between gap-2 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-2.5 py-1.5 min-w-[165px]"
                  >
                    <Text className="text-xs text-zinc-700 dark:text-zinc-200 flex-1" numberOfLines={1}>
                      {sel.placeholder || 'Select an option...'}
                    </Text>
                    <ChevronDown size={13} color="#71717a" />
                  </Pressable>
                );
              }

              const btn = comp as BotButtonComponent;
              const cId = btn.id ?? btn.customId ?? btn.custom_id ?? `btn_${rowIdx}_${cIdx}`;
              const norm = typeof btn.style === 'string' ? btn.style.toLowerCase() : btn.style;
              const linkMode = (norm === 'link' || norm === 5) && Boolean(btn.url);
              const isBusy = busyCustomId === cId;

              return (
                <Pressable
                  key={cId}
                  disabled={Boolean(btn.disabled) || isBusy}
                  onPress={() => {
                    if (linkMode && btn.url) {
                      Linking.openURL(btn.url).catch(() => undefined);
                    } else {
                      void triggerButton(btn);
                    }
                  }}
                  className={`flex-row items-center gap-1 rounded-lg border px-2.5 py-1.5 ${buttonBg(btn.style)} ${
                    btn.disabled || isBusy ? 'opacity-50' : ''
                  }`}
                >
                  <Text className={`text-xs font-semibold ${buttonTextClass(btn.style)}`}>
                    {isBusy ? 'Sending...' : btn.label}
                  </Text>
                  {linkMode && <ExternalLink size={11} color="#71717a" />}
                </Pressable>
              );
            })}
          </View>
        ))}

        <Modal
          visible={Boolean(activeSelect)}
          transparent
          animationType="fade"
          onRequestClose={() => setActiveSelect(null)}
        >
          <Pressable
            onPress={() => setActiveSelect(null)}
            className="flex-1 bg-black/60 justify-end"
          >
            <View className="rounded-t-2xl bg-white dark:bg-zinc-950 border-t border-zinc-200 dark:border-zinc-800 p-4 max-h-[60%]">
              <View className="flex-row items-center justify-between mb-3">
                <Text className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
                  {activeSelect?.placeholder || 'Select an option'}
                </Text>
                <Pressable onPress={() => setActiveSelect(null)} className="p-1">
                  <X size={18} color="#71717a" />
                </Pressable>
              </View>
              <ScrollView>
                {(activeSelect?.options || []).map((opt) => (
                  <Pressable
                    key={opt.value}
                    onPress={() => activeSelect && void triggerSelect(activeSelect, opt.value)}
                    className="py-2.5 px-2 border-b border-zinc-200 dark:border-zinc-800"
                  >
                    <Text className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
                      {opt.label}
                    </Text>
                    {Boolean(opt.description) && (
                      <Text className="text-xs text-zinc-500 mt-0.5">{opt.description}</Text>
                    )}
                  </Pressable>
                ))}
              </ScrollView>
            </View>
          </Pressable>
        </Modal>
      </View>
    );
  }

  const baseColor = isSelf
    ? 'text-white dark:text-zinc-950'
    : 'text-zinc-900 dark:text-zinc-100';
  const linkColor = isSelf ? 'text-sky-300 dark:text-blue-600' : 'text-blue-600 dark:text-blue-400';

  const normalizedBody = replaceEmojiShortcodes(message.body || '');
  const segments = normalizedBody.split(/(```[\s\S]*?```)/g);
  const detectedNebronLinks: NebronLinkTarget[] = [];
  const seenLinkRoutes = new Set<string>();
  for (const line of normalizedBody.split('\n')) {
    for (const p of tokenizeInline(line)) {
      if (p.type === 'url') {
        const parsed = parseNebronLink(p.url);
        if (parsed && !seenLinkRoutes.has(parsed.route) && detectedNebronLinks.length < 2) {
          seenLinkRoutes.add(parsed.route);
          detectedNebronLinks.push(parsed);
        }
      }
    }
  }

  const openMention = async (username: string) => {
    try {
      const user = await profileApi.getPublicProfile(username);
      if (user?.userId) router.push(`/users/${user.userId}` as never);
    } catch {
      showToast('User unavailable', `@${username} could not be opened.`, 'error');
    }
  };

  return (
    <View className="gap-1">
      {segments.map((seg, segIdx) => {
        if (seg.startsWith('```') && seg.endsWith('```') && seg.length >= 6) {
          const code = seg.replace(/^```[a-zA-Z0-9_-]*\n?/, '').replace(/```$/, '').trimEnd();
          return (
            <View
              key={`cb-${segIdx}`}
              className="rounded-lg bg-black/20 dark:bg-black/40 px-2.5 py-2 my-0.5"
            >
              <Text className={`text-xs font-mono ${baseColor}`}>{code}</Text>
            </View>
          );
        }

        const lines = seg.split('\n').filter((l, idx, arr) => l !== '' || (idx > 0 && idx < arr.length - 1));
        return lines.map((line, lineIdx) => {
          const isQuote = /^\s*>\s?/.test(line);
          const cleanLine = isQuote ? line.replace(/^\s*>\s?/, '') : line;
          const pieces = tokenizeInline(cleanLine);

          const textEl = (
            <Text key={`ln-${segIdx}-${lineIdx}`} className={`text-sm leading-5 ${baseColor}`}>
              {pieces.map((p, pIdx) => {
                if (p.type === 'bold') {
                  return (
                    <Text key={pIdx} className="font-bold">
                      {p.text}
                    </Text>
                  );
                }
                if (p.type === 'italic') {
                  return (
                    <Text key={pIdx} className="italic">
                      {p.text}
                    </Text>
                  );
                }
                if (p.type === 'strike') {
                  return (
                    <Text key={pIdx} className="line-through opacity-80">
                      {p.text}
                    </Text>
                  );
                }
                if (p.type === 'code') {
                  return (
                    <Text key={pIdx} className="font-mono text-xs bg-black/15 px-1 rounded">
                      {p.text}
                    </Text>
                  );
                }
                if (p.type === 'url') {
                  const inApp = parseNebronLink(p.url);
                  return (
                    <Text
                      key={pIdx}
                      onPress={() => {
                        if (inApp) {
                          router.push(inApp.route as never);
                        } else {
                          Linking.openURL(p.url).catch(() => undefined);
                        }
                      }}
                      className={`underline font-medium ${linkColor}`}
                    >
                      {p.url}
                    </Text>
                  );
                }
                if (p.type === 'mention') {
                  return (
                    <Text
                      key={pIdx}
                      onPress={() => {
                        void openMention(p.username);
                      }}
                      className={`font-semibold ${linkColor}`}
                    >
                      {p.raw}
                    </Text>
                  );
                }
                if (p.type === 'hashtag') {
                  return (
                    <Text
                      key={pIdx}
                      onPress={() => router.push(`/hashtag/${encodeURIComponent(p.tag)}` as never)}
                      className={`font-semibold ${linkColor}`}
                    >
                      {p.raw}
                    </Text>
                  );
                }
                return (
                  <HighlightedText
                    key={pIdx}
                    text={p.text}
                    query={highlightQuery}
                    baseClass={`text-sm leading-5 ${baseColor}`}
                  />
                );
              })}
            </Text>
          );

          if (isQuote) {
            return (
              <View
                key={`q-${segIdx}-${lineIdx}`}
                className="border-l-2 border-zinc-400/70 pl-2 opacity-85"
              >
                {textEl}
              </View>
            );
          }
          return textEl;
        });
      })}

      {detectedNebronLinks.map((link) => (
        <NebronRichLinkCard key={link.route} link={link} messageBody={message.body} />
      ))}
    </View>
  );
}
