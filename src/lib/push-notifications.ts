import { Platform } from 'react-native';
import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { notificationsApi } from './notifications-api';
import { resolveNotificationDeepLink } from './notification-routing';

let configuredHandler = false;

export function configureForegroundNotifications(): void {
  if (configuredHandler || Platform.OS === 'web') return;
  configuredHandler = true;
  try {
    Notifications.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowAlert: true,
        shouldShowBanner: true,
        shouldShowList: true,
        shouldPlaySound: true,
        shouldSetBadge: true,
      }),
    });
  } catch {
    // Ignore in unsupported/test environments
  }
}

configureForegroundNotifications();

function getExpoProjectId(): string | undefined {
  const extra = Constants.expoConfig?.extra as { eas?: { projectId?: string } } | undefined;
  return extra?.eas?.projectId ?? Constants.easConfig?.projectId ?? undefined;
}

export async function registerForPushNotificationsAsync(): Promise<string | null> {
  if (Platform.OS !== 'ios' && Platform.OS !== 'android') {
    return null;
  }

  try {
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('default', {
        name: 'Default',
        importance: Notifications.AndroidImportance.MAX,
        vibrationPattern: [0, 250, 250, 250],
        lightColor: '#3b82f6',
      }).catch(() => undefined);
    }

    const existing = await Notifications.getPermissionsAsync();
    let finalStatus = existing.status;

    if (finalStatus !== 'granted') {
      const requested = await Notifications.requestPermissionsAsync();
      finalStatus = requested.status;
    }

    if (finalStatus !== 'granted') {
      return null;
    }

    const projectId = getExpoProjectId();
    const tokenResponse = await Notifications.getExpoPushTokenAsync(
      projectId ? { projectId } : undefined
    );
    const token = tokenResponse.data;
    if (!token) return null;

    await notificationsApi.subscribeMobile({
      token,
      platform: Platform.OS === 'ios' ? 'ios' : 'android',
      deviceName: Device.modelName ?? undefined,
    });

    return token;
  } catch {
    return null;
  }
}

export async function initMobilePushOnLogin(): Promise<string | null> {
  try {
    const prefs = await notificationsApi.getPreferences();
    if (!prefs.pushEnabled) {
      return null;
    }
    return await registerForPushNotificationsAsync();
  } catch {
    return null;
  }
}

export function subscribeNotificationTaps(onNavigate: (route: string) => void): () => void {
  if (Platform.OS === 'web') {
    return () => undefined;
  }

  let handledInitialId: string | null = null;

  const handleResponse = (response: Notifications.NotificationResponse | null | undefined) => {
    if (!response) return;
    const reqId = response.notification.request.identifier;
    if (handledInitialId && reqId === handledInitialId) return;
    handledInitialId = reqId;
    const rawData = response.notification.request.content.data as
      | Record<string, unknown>
      | undefined;
    const route = resolveNotificationDeepLink(rawData);
    if (route) {
      onNavigate(route);
    }
  };

  Notifications.getLastNotificationResponseAsync()
    .then((last) => handleResponse(last))
    .catch(() => undefined);

  const sub = Notifications.addNotificationResponseReceivedListener((response) => {
    handledInitialId = null;
    handleResponse(response);
  });

  return () => {
    sub.remove();
  };
}
