import * as React from 'react';
import { useColorScheme } from 'react-native';
import * as SystemUI from 'expo-system-ui';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { ToastProvider } from '@/components/ui/Toast';
import {
  hydrateQueryClientFromStorage,
  subscribeQueryCachePersistence,
} from '@/lib/query-cache';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      staleTime: 60_000,
      gcTime: 1000 * 60 * 60 * 12,
      refetchOnWindowFocus: false,
      refetchOnReconnect: true,
    },
  },
});

export function AppProviders({ children }: { children: React.ReactNode }) {
  const isDark = useColorScheme() === 'dark';
  const bg = isDark ? '#09090b' : '#ffffff';

  React.useEffect(() => {
    void SystemUI.setBackgroundColorAsync(bg).catch(() => undefined);
  }, [bg]);

  React.useEffect(() => {
    void hydrateQueryClientFromStorage(queryClient);
    return subscribeQueryCachePersistence(queryClient);
  }, []);

  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: bg }}>
      <SafeAreaProvider style={{ flex: 1, backgroundColor: bg }}>
        <QueryClientProvider client={queryClient}>
          <ToastProvider>{children}</ToastProvider>
        </QueryClientProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
