import * as React from 'react';
import { AppState, Pressable, Text, View } from 'react-native';
import { usePathname, useRouter } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MessageSquare, X } from 'lucide-react-native';
import { Avatar } from '@/components/ui/Avatar';
import { getWsClient } from '@/hooks/useWs';
import { useProfile } from '@/hooks/useProfile';
import { getPublicBotProfile } from '@/lib/bot-interactions-api';
import { profileApi } from '@/lib/profile-api';
import {
  formatInAppMessageSnippet,
  shouldShowInAppMessageToast,
} from '@/lib/in-app-notifications';
import { useAuthStore } from '@/stores/auth-store';
import { useChatPrefsStore } from '@/stores/chat-store';
import { soundEffects } from '@/lib/sound-effects';

interface ToastState {
  id: string;
  conversationId: string;
  spaceId?: string | null;
  channelId?: string | null;
  senderId: string;
  senderName: string;
  avatarUrl: string | null;
  snippet: string;
}

function extractSubFromJwt(token: string | null | undefined): string | undefined {
  if (!token) return undefined;
  try {
    const parts = token.split('.');
    if (parts.length < 2) return undefined;
    const b64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const pad = b64.length % 4 === 0 ? '' : '='.repeat(4 - (b64.length % 4));
    const json = typeof atob === 'function' ? atob(b64 + pad) : '';
    if (!json) return undefined;
    const parsed = JSON.parse(json) as { sub?: unknown; userId?: unknown };
    if (typeof parsed.sub === 'string' && parsed.sub) return parsed.sub;
    if (typeof parsed.userId === 'string' && parsed.userId) return parsed.userId;
  } catch {
    // Ignore malformed JWT
  }
  return undefined;
}

export function InAppMessageBanner() {
  const router = useRouter();
  const pathname = usePathname();
  const insets = useSafeAreaInsets();
  const queryClient = useQueryClient();
  const authUserId = useAuthStore((s) => s.user?.userId);
  const accessToken = useAuthStore((s) => s.accessToken);
  const authStatus = useAuthStore((s) => s.status);
  const { data: myProfile } = useProfile();
  const currentUserId = authUserId || myProfile?.userId || extractSubFromJwt(accessToken);

  const [banner, setBanner] = React.useState<ToastState | null>(null);
  const pathnameRef = React.useRef(pathname);
  const currentUserIdRef = React.useRef(currentUserId);
  const timerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);

  React.useEffect(() => {
    pathnameRef.current = pathname;
  }, [pathname]);

  React.useEffect(() => {
    currentUserIdRef.current = currentUserId;
  }, [currentUserId]);

  const dismiss = React.useCallback(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    setBanner(null);
  }, []);

  React.useEffect(() => {
    if (authStatus !== 'authenticated') {
      dismiss();
      return;
    }

    const client = getWsClient();
    const offNew = client.on(
      'message.new',
      async (payload?: {
        conversationId?: string;
        spaceId?: string;
        channelId?: string;
        senderId?: string;
        message?: any;
      }) => {
        const msg = payload?.message;
        const convId = payload?.conversationId || msg?.conversationId;
        const spaceId = payload?.spaceId || msg?.spaceId || null;
        const channelId = payload?.channelId || msg?.channelId || null;
        const senderId = payload?.senderId || msg?.senderId;
        const isSpaceMessage = Boolean(spaceId || channelId || msg?.spaceId || msg?.channelId);

        // In Spaces, only show top message banner if pinged (@you), @everyone, or @here
        if (isSpaceMessage) {
          const myId = currentUserIdRef.current;
          const bodyText = typeof msg?.body === 'string' ? msg.body : '';
          const mentionsList: string[] = Array.isArray(msg?.mentions) ? msg.mentions : [];
          const hasDirectPing = Boolean(myId && mentionsList.includes(myId));
          const hasBroadcastPing = /@(?:everyone|here)\b/i.test(bodyText);
          if (!hasDirectPing && !hasBroadcastPing) {
            return;
          }
        }

        if (useChatPrefsStore.getState().myPresenceState === 'focus') {
          return;
        }
        if (
          !shouldShowInAppMessageToast({
            pathname: pathnameRef.current,
            currentUserId: currentUserIdRef.current,
            senderId,
            conversationId: convId,
            appState: AppState.currentState,
          })
        ) {
          return;
        }

        let senderName = msg?.botName || 'New message';
        let avatarUrl: string | null = msg?.botAvatarUrl ?? null;
        if (msg?.isBot || msg?.kind === 'bot') {
          try {
            const bot = await queryClient.ensureQueryData({
              queryKey: ['bot-profile', senderId],
              queryFn: () => getPublicBotProfile(senderId),
              staleTime: 60_000,
            });
            senderName = bot?.name || senderName;
            avatarUrl = bot?.avatarUrl ?? avatarUrl;
          } catch {
            // Keep fallback botName
          }
        } else {
          try {
            const profile = await queryClient.ensureQueryData({
              queryKey: ['user-by-id', senderId],
              queryFn: () => profileApi.getUserById(senderId),
              staleTime: 60_000,
            });
            senderName = profile?.name || (profile?.username ? `@${profile.username}` : 'New message');
            avatarUrl = profile?.avatarUrl ?? null;
          } catch {
            // Keep fallback senderName
          }
        }

        if (timerRef.current) {
          clearTimeout(timerRef.current);
        }

        soundEffects.play('message_receive', 350);
        setBanner({
          id: msg?.id || `${convId}-${Date.now()}`,
          conversationId: convId,
          spaceId,
          channelId,
          senderId,
          senderName,
          avatarUrl,
          snippet: formatInAppMessageSnippet(msg || {}),
        });

        timerRef.current = setTimeout(() => {
          setBanner(null);
          timerRef.current = null;
        }, 4500);
      }
    );

    return () => {
      offNew();
      if (timerRef.current) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [authStatus, dismiss, queryClient]);

  if (!banner) return null;

  return (
    <View
      pointerEvents="box-none"
      style={{ top: Math.max(insets.top + 8, 16) }}
      className="absolute left-3 right-3 z-50"
    >
      <Pressable
        onPress={() => {
          const target = banner.conversationId;
          let targetSpaceId = banner.spaceId || null;
          let targetChannelId = banner.channelId || null;

          // Resolve Space channel from React Query cache if not present on WS payload
          if (!targetSpaceId || !targetChannelId) {
            const cachedSpaces = queryClient.getQueriesData<any>({ queryKey: ['space'] });
            for (const [, detail] of cachedSpaces) {
              const channels: any[] = detail?.channels || [];
              const match = channels.find((ch) => ch?.conversationId === target);
              if (match && detail?.space?.id && match?.id) {
                targetSpaceId = detail.space.id;
                targetChannelId = match.id;
                break;
              }
            }
          }

          dismiss();
          if (targetSpaceId && targetChannelId) {
            router.push(
              `/spaces/${encodeURIComponent(targetSpaceId)}/channels/${encodeURIComponent(
                targetChannelId
              )}` as never
            );
          } else {
            router.push(`/chat/${encodeURIComponent(target)}` as never);
          }
        }}
        className="rounded-2xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3.5 py-3 flex-row items-center gap-3 shadow-lg"
      >
        <Avatar uri={banner.avatarUrl} name={banner.senderName} size="md" />
        <View className="flex-1 min-w-0">
          <View className="flex-row items-center gap-1.5">
            <MessageSquare size={12} color="#3b82f6" />
            <Text className="text-xs font-bold text-zinc-900 dark:text-zinc-100" numberOfLines={1}>
              {banner.senderName}
            </Text>
          </View>
          <Text className="text-xs text-zinc-600 dark:text-zinc-300 mt-0.5" numberOfLines={1}>
            {banner.snippet}
          </Text>
        </View>
        <Pressable
          onPress={(e) => {
            e.stopPropagation();
            dismiss();
          }}
          hitSlop={10}
          className="p-1"
        >
          <X size={16} color="#71717a" />
        </Pressable>
      </Pressable>
    </View>
  );
}
