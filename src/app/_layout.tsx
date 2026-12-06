import '../global.css';
import * as React from 'react';
import { Stack, useRouter, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as SplashScreen from 'expo-splash-screen';
import { AppProviders } from '@/providers/AppProviders';
import { bindMobileApiClient, useAuthStore } from '@/stores/auth-store';
import { useServerStore } from '@/stores/server-store';

SplashScreen.preventAutoHideAsync().catch(() => undefined);
bindMobileApiClient();

function AuthNavigationGate({ children }: { children: React.ReactNode }) {
  const status = useAuthStore((s) => s.status);
  const hydrateAuth = useAuthStore((s) => s.hydrate);
  const hydrateServer = useServerStore((s) => s.hydrate);
  const serverHydrated = useServerStore((s) => s.hydrated);
  const segments = useSegments();
  const router = useRouter();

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
  return (
    <AppProviders>
      <StatusBar style="auto" />
      <AuthNavigationGate>
        <Stack
          screenOptions={{
            headerShown: false,
            animation: 'slide_from_right',
            gestureEnabled: true,
            fullScreenGestureEnabled: true,
          }}
        />
      </AuthNavigationGate>
    </AppProviders>
  );
}
