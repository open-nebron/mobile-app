import * as React from 'react';
import { Image, Linking, Pressable, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import {
  ChevronRight,
  ExternalLink,
  FileText,
  Film,
  Hash,
  Layers,
  LogOut,
  MapPin,
  PhoneCall,
  Pin,
  Radio,
  Shield,
  User,
  UserMinus,
  UserPlus,
} from 'lucide-react-native';
import { useToast } from '@/components/ui/Toast';
import { profileApi } from '@/lib/profile-api';
import { normalizeMediaUrl } from '@/lib/server-config';
import { parseNebronLink, type NebronLinkTarget } from '@/lib/share-utils';
import { useServerStore } from '@/stores/server-store';
import {
  parseLocationMessageBody,
  parseStickerMessageBody,
  replaceEmojiShortcodes,
} from '@/lib/chat-markdown';
import type { ChatMessage } from '@/types/chat';

interface Props {
  message: ChatMessage;
  isSelf: boolean;
  highlightQuery?: string;
  onStickerPress?: (stickerId: string) => void;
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

export function MessageRichBody({
  message,
  isSelf,
  highlightQuery,
  onStickerPress,
}: Props) {
  const router = useRouter();
  const { showToast } = useToast();
  const serverConfig = useServerStore((s) => s.config);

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
    let label = 'Voice / Video Call';
    try {
      const parsed = JSON.parse(message.body) as { mode?: string; status?: string };
      label = parsed.mode === 'video' ? 'Video Call Invite' : 'Voice Call Invite';
    } catch {
      // keep default
    }
    return (
      <View className="flex-row items-center gap-2 py-0.5">
        <PhoneCall size={15} color={isSelf ? '#10b981' : '#34d399'} />
        <Text
          className={`text-sm font-medium ${
            isSelf ? 'text-white dark:text-zinc-950' : 'text-zinc-900 dark:text-zinc-100'
          }`}
        >
          {label}
        </Text>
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
        onPress={() => onStickerPress?.(sticker.stickerId)}
        className="items-center justify-center py-1"
      >
        <Image
          source={{ uri }}
          className="w-32 h-32 rounded-xl"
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

      {detectedNebronLinks.map((link) => {
        const CardIcon =
          link.kind === 'reel'
            ? Film
            : link.kind === 'space_invite'
              ? Layers
              : link.kind === 'profile'
                ? User
                : link.kind === 'live'
                  ? Radio
                  : FileText;
        const iconColor =
          link.kind === 'space_invite'
            ? '#10b981'
            : link.kind === 'live'
              ? '#ef4444'
              : '#3b82f6';
        return (
          <Pressable
            key={link.route}
            onPress={() => router.push(link.route as never)}
            className="mt-1 rounded-xl border border-zinc-300/40 dark:border-zinc-700/60 bg-black/10 dark:bg-black/25 px-3 py-2.5 flex-row items-center gap-2.5 min-w-[205px]"
          >
            <View className="w-8 h-8 rounded-lg bg-black/15 dark:bg-white/10 items-center justify-center">
              <CardIcon size={16} color={iconColor} />
            </View>
            <View className="flex-1 min-w-0">
              <Text
                className={`text-xs font-semibold ${baseColor}`}
                numberOfLines={1}
              >
                {link.label}
              </Text>
              <Text
                className={`text-[11px] font-medium ${linkColor}`}
                numberOfLines={1}
              >
                {link.cta}
              </Text>
            </View>
            <ChevronRight size={15} color="#71717a" />
          </Pressable>
        );
      })}
    </View>
  );
}
