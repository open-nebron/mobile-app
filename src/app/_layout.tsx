import '../global.css';
import * as React from 'react';
import { useColorScheme } from 'react-native';
import { Stack, useRouter, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as SplashScreen from 'expo-splash-screen';
import { registerGlobals } from '@livekit/react-native';
import { ActiveCallBanner, CallOverlayModal } from '@/components/call/CallOverlayModal';
import { BotModalOverlay } from '@/components/chat/BotModalOverlay';
import { InAppMessageBanner } from '@/components/chat/InAppMessageBanner';
import { AppUpdateGate } from '@/components/layout/AppUpdateGate';
import { useWsConnection } from '@/hooks/useWs';
import { AppProviders } from '@/providers/AppProviders';
import {
  initMobilePushOnLogin,
  subscribeNotificationTaps,
} from '@/lib/push-notifications';
import { bindMobileApiClient, useAuthStore } from '@/stores/auth-store';
import { useServerStore } from '@/stores/server-store';

try {
  registerGlobals();
} catch {
  // Ignore in non-native/test environments
}

SplashScreen.preventAutoHideAsync().catch(() => undefined);
bindMobileApiClient();

function AuthNavigationGate({ children }: { children: React.ReactNode }) {
  useWsConnection();
  const status = useAuthStore((s) => s.status);
  const hydrateAuth = useAuthStore((s) => s.hydrate);
  const hydrateServer = useServerStore((s) => s.hydrate);
  const serverHydrated = useServerStore((s) => s.hydrated);
  const segments = useSegments();
  const router = useRouter();
  const registeredPushSessionRef = React.useRef(false);

  React.useEffect(() => {
    if (!serverHydrated || status !== 'authenticated') {
      registeredPushSessionRef.current = false;
      return;
    }
    if (!registeredPushSessionRef.current) {
      registeredPushSessionRef.current = true;
      initMobilePushOnLogin().catch(() => undefined);
    }

    return subscribeNotificationTaps((route) => {
      router.push(route as never);
    });
  }, [serverHydrated, status, router]);

  React.useEffect(() => {
    let mounted = true;
    (async () => {
      await hydrateServer();
      if (mounted) {
        await hydrateAuth();
        await SplashScreen.hideAsync().catch(() => undefined);
      }
    })();
    return () => {
      mounted = false;
    };
  }, [hydrateServer, hydrateAuth]);

  React.useEffect(() => {
    if (!serverHydrated || status === 'idle' || status === 'hydrating') return;
    const inAuthGroup = segments[0] === '(auth)';

    if (status === 'unauthenticated' && !inAuthGroup) {
      router.replace('/(auth)/login');
    } else if (status === 'authenticated' && inAuthGroup) {
      router.replace('/(tabs)');
    }
  }, [serverHydrated, status, segments, router]);

  return <>{children}</>;
}

export default function RootLayout() {
  const isDark = useColorScheme() === 'dark';
  const bg = isDark ? '#09090b' : '#fafafa';

  return (
    <AppProviders>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <AuthNavigationGate>
        <InAppMessageBanner />
        <ActiveCallBanner />
        <Stack
          screenOptions={{
            headerShown: false,
            animation: 'ios_from_right',
            animationDuration: 220,
            gestureEnabled: true,
            fullScreenGestureEnabled: true,
            contentStyle: { backgroundColor: bg },
            navigationBarColor: bg,
          }}
        />
        <CallOverlayModal />
        <BotModalOverlay />
        <AppUpdateGate />
      </AuthNavigationGate>
    </AppProviders>
  );
}
