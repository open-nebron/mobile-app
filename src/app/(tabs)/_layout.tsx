import { useEffect, useMemo, useRef } from 'react';
import { Tabs, usePathname, useRouter } from 'expo-router';
import { Animated, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useQuery } from '@tanstack/react-query';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import * as Haptics from 'expo-haptics';
import { Compass, Film, Home, Layers, MessageSquare } from 'lucide-react-native';
import { chatApi } from '@/lib/chat-api';
import { computeTotalUnreadChats } from '@/lib/in-app-notifications';
import { useAppTheme } from '@/lib/theme';
import { useAuthStore } from '@/stores/auth-store';
import { useChatPrefsStore } from '@/stores/chat-store';

const TAB_ROUTES = ['/', '/explore', '/reels', '/spaces', '/chat'] as const;

function resolveTabIndex(pathname: string): number {
  const normalized = pathname === '' || pathname === '/index' ? '/' : pathname;
  const idx = TAB_ROUTES.indexOf(normalized as (typeof TAB_ROUTES)[number]);
  return idx >= 0 ? idx : 0;
}

export default function TabsLayout() {
  const { palette, shared } = useAppTheme();
  const insets = useSafeAreaInsets();
  const bg = palette.surface;
  const pathname = usePathname();
  const router = useRouter();
  const translateX = useRef(new Animated.Value(0)).current;
  const currentIndex = resolveTabIndex(pathname);
  const currentIndexRef = useRef(currentIndex);
  const useFloatingDock = currentIndex === 0 || currentIndex === 3;
  const authStatus = useAuthStore((s) => s.status);
  const locallyUnreadConversationIds = useChatPrefsStore((s) => s.locallyUnreadConversationIds);

  const conversationsQuery = useQuery({
    queryKey: ['conversations', 'all'],
    queryFn: () => chatApi.listConversations({ kind: 'all', limit: 50 }),
    enabled: authStatus === 'authenticated',
    staleTime: 15_000,
  });

  const totalUnreadChats = useMemo(
    () => computeTotalUnreadChats(conversationsQuery.data, locallyUnreadConversationIds),
    [conversationsQuery.data, locallyUnreadConversationIds]
  );

  useEffect(() => {
    currentIndexRef.current = currentIndex;
  }, [currentIndex]);

  const panGesture = useMemo(
    () =>
      Gesture.Pan()
        .runOnJS(true)
        .activeOffsetX([-38, 38])
        .failOffsetY([-18, 18])
        .onUpdate((e) => {
          const idx = currentIndexRef.current;
          const atLeftEdge = idx <= 0 && e.translationX > 0;
          const atRightEdge = idx >= TAB_ROUTES.length - 1 && e.translationX < 0;
          const factor = atLeftEdge || atRightEdge ? 0.1 : 0.26;
          const clamped = Math.max(-72, Math.min(72, e.translationX * factor));
          translateX.setValue(clamped);
        })
        .onEnd((e) => {
          const idx = currentIndexRef.current;
          const swipedNext =
            e.translationX < -65 || (e.velocityX < -550 && e.translationX < -24);
          const swipedPrev =
            e.translationX > 65 || (e.velocityX > 550 && e.translationX > 24);

          if (swipedNext && idx < TAB_ROUTES.length - 1) {
            void Haptics.selectionAsync().catch(() => {});
            router.navigate(TAB_ROUTES[idx + 1]);
          } else if (swipedPrev && idx > 0) {
            void Haptics.selectionAsync().catch(() => {});
            router.navigate(TAB_ROUTES[idx - 1]);
          }

          Animated.spring(translateX, {
            toValue: 0,
            useNativeDriver: true,
            damping: 20,
            stiffness: 260,
            mass: 0.8,
          }).start();
        })
        .onFinalize(() => {
          Animated.spring(translateX, {
            toValue: 0,
            useNativeDriver: true,
            damping: 20,
            stiffness: 260,
            mass: 0.8,
          }).start();
        }),
    [router, translateX]
  );

  const tabBarStyle = useFloatingDock
    ? {
        position: 'absolute' as const,
        bottom: Math.max(12, insets.bottom + 4),
        left: 16,
        right: 16,
        height: 62,
        paddingBottom: 6,
        paddingTop: 6,
        paddingHorizontal: 8,
        borderRadius: 9999,
        backgroundColor: palette.tabBarFloatingBg,
        borderTopWidth: 1,
        borderWidth: 1,
        borderColor: palette.tabBarBorder,
        elevation: 12,
        shadowColor: '#000000',
        shadowOffset: { width: 0, height: 8 },
        shadowOpacity: 0.28,
        shadowRadius: 16,
      }
    : {
        backgroundColor: bg,
        borderTopWidth: 0,
        elevation: 0,
        height: 60,
        paddingBottom: 6,
        paddingTop: 6,
      };

  return (
    <View style={{ flex: 1, backgroundColor: bg }}>
      <GestureDetector gesture={panGesture}>
        <Animated.View style={{ flex: 1, backgroundColor: bg, transform: [{ translateX }] }}>
          <Tabs
            detachInactiveScreens={false}
            screenListeners={{
              tabPress: () => {
                void Haptics.selectionAsync().catch(() => {});
              },
            }}
            screenOptions={{
              headerShown: false,
              animation: 'fade',
              sceneStyle: { backgroundColor: bg },
              tabBarHideOnKeyboard: true,
              tabBarActiveTintColor: palette.primary,
              tabBarInactiveTintColor: palette.onSurfaceVariant,
              tabBarStyle,
              tabBarLabelStyle: {
                fontSize: 11,
                fontWeight: '600',
              },
            }}
          >
            <Tabs.Screen
              name="index"
              options={{
                title: 'Home',
                tabBarIcon: ({ color, size }) => <Home size={size} color={color} />,
              }}
            />
            <Tabs.Screen
              name="explore"
              options={{
                title: 'Explore',
                tabBarIcon: ({ color, size }) => <Compass size={size} color={color} />,
              }}
            />
            <Tabs.Screen
              name="reels"
              options={{
                title: 'Reels',
                tabBarIcon: ({ color, size }) => <Film size={size} color={color} />,
              }}
            />
            <Tabs.Screen
              name="spaces"
              options={{
                title: 'Spaces',
                tabBarIcon: ({ color, size }) => <Layers size={size} color={color} />,
              }}
            />
            <Tabs.Screen
              name="chat"
              options={{
                title: 'Messages',
                tabBarBadge:
                  totalUnreadChats > 0
                    ? totalUnreadChats > 99
                      ? '99+'
                      : totalUnreadChats
                    : undefined,
                tabBarBadgeStyle: {
                  backgroundColor: shared.infoBlue,
                  color: shared.onInfoBlue,
                  fontSize: 10,
                  fontWeight: '700',
                },
                tabBarIcon: ({ color, size }) => <MessageSquare size={size} color={color} />,
              }}
            />
          </Tabs>
        </Animated.View>
      </GestureDetector>
    </View>
  );
}
