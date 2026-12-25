import { Platform } from 'react-native';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { chatApi } from './chat-api';
import { voiceApi } from './voice-api';
import { notificationsApi } from './notifications-api';
import { resolveNotificationDeepLink } from './notification-routing';

let configuredHandler = false;

export function configureForegroundNotifications(): void {
  if (configuredHandler || Platform.OS === 'web') return;
  configuredHandler = true;
  try {
    Notifications.setNotificationHandler({
      handleNotification: async () => ({
        // App is open in foreground: suppress external OS banner/sound;
        // real-time in-app WS events already update UI and show in-app feedback.
        shouldShowAlert: false,
        shouldShowBanner: false,
        shouldShowList: false,
        shouldPlaySound: false,
        shouldSetBadge: true,
      }),
    });
  } catch {
    // Ignore in unsupported/test environments
  }
}

configureForegroundNotifications();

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
        lightColor: '#6366f1',
      }).catch(() => undefined);
    }

    // Register interactive notification categories (Reply, Mute, Mark Read).
    await Notifications.setNotificationCategoryAsync('chat_message', [
      {
        identifier: 'reply',
        buttonTitle: 'Reply',
        textInput: {
          submitButtonTitle: 'Send',
          placeholder: 'Type a reply...',
        },
        options: {
          opensAppToForeground: false,
        },
      },
      {
        identifier: 'mark_read',
        buttonTitle: 'Mark Read',
        options: {
          opensAppToForeground: false,
        },
      },
      {
        identifier: 'mute',
        buttonTitle: 'Mute 8h',
        options: {
          opensAppToForeground: false,
        },
      },
    ]).catch(() => undefined);

    await Notifications.setNotificationCategoryAsync('incoming_call', [
      {
        identifier: 'accept_call',
        buttonTitle: 'Accept',
        options: {
          opensAppToForeground: true,
        },
      },
      {
        identifier: 'decline_call',
        buttonTitle: 'Decline',
        options: {
          opensAppToForeground: false,
          isDestructive: true,
        },
      },
    ]).catch(() => undefined);

    const existing = await Notifications.getPermissionsAsync();
    let finalStatus = existing.status;

    if (finalStatus !== 'granted') {
      const requested = await Notifications.requestPermissionsAsync();
      finalStatus = requested.status;
    }

    if (finalStatus !== 'granted') {
      return null;
    }

    const tokenResponse = await Notifications.getDevicePushTokenAsync();
    const token = typeof tokenResponse.data === 'string' ? tokenResponse.data : null;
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
    const actionId = response.actionIdentifier;
    const rawData = response.notification.request.content.data as
      | Record<string, unknown>
      | undefined;
    const conversationId =
      typeof rawData?.conversationId === 'string' ? rawData.conversationId : '';
    const messageId =
      typeof rawData?.messageId === 'string' ? rawData.messageId : '';
    const senderId =
      typeof rawData?.senderId === 'string' ? rawData.senderId : '';

    if (actionId === 'decline_call') {
      const callId = typeof rawData?.callId === 'string' ? rawData.callId : '';
      if (callId) {
        void voiceApi.rejectCall(callId, 'reject').catch(() => undefined);
      }
      void Notifications.dismissNotificationAsync(reqId).catch(() => undefined);
      return;
    }

    if (actionId === 'accept_call') {
      const route = resolveNotificationDeepLink(rawData);
      if (route) onNavigate(route);
      void Notifications.dismissNotificationAsync(reqId).catch(() => undefined);
      return;
    }

    if (actionId === 'reply' && conversationId) {
      const replyText = (response.userText || '').trim();
      if (replyText) {
        void chatApi
          .sendMessageHttp(conversationId, {
            body: replyText,
            clientId: `notif-${Date.now()}`,
          })
          .catch(() => undefined);
        void Notifications.dismissNotificationAsync(reqId).catch(() => undefined);
      }
      return;
    }

    if (actionId === 'mark_read' && conversationId && messageId) {
      void chatApi.markRead(conversationId, messageId).catch(() => undefined);
      void Notifications.dismissNotificationAsync(reqId).catch(() => undefined);
      return;
    }

    if (actionId === 'mute' && senderId) {
      const until = new Date(Date.now() + 8 * 60 * 60 * 1000).toISOString();
      void chatApi
        .muteUser(senderId, { calls: false, messages: true, until })
        .catch(() => undefined);
      void Notifications.dismissNotificationAsync(reqId).catch(() => undefined);
      return;
    }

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
