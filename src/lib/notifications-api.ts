import { apiRequest } from './api-client';

export interface NotificationItem {
  id: string;
  userId: string;
  type: string;
  title: string;
  body: string;
  data: Record<string, unknown>;
  read: boolean;
  createdAt: string;
}

export interface NotificationListResponse {
  notifications: NotificationItem[];
  hasMore: boolean;
  nextCursor: string | null;
  unreadCount: number;
}

export interface NotificationPreferences {
  userId: string;
  emailDigest: boolean;
  pushEnabled: boolean;
  mutedTypes: string[];
}

export const notificationsApi = {
  async list(limit: number = 20, before?: string): Promise<NotificationListResponse> {
    const query = new URLSearchParams({ limit: String(limit) });
    if (before) query.set('before', before);
    return apiRequest<NotificationListResponse>('notifications', `/notifications?${query.toString()}`);
  },

  async unreadCount(): Promise<{ unreadCount: number }> {
    return apiRequest<{ unreadCount: number }>('notifications', '/notifications/unread-count');
  },

  async markRead(id: string): Promise<{ notification: NotificationItem; unreadCount: number }> {
    return apiRequest<{ notification: NotificationItem; unreadCount: number }>(
      'notifications',
      `/notifications/${encodeURIComponent(id)}/read`,
      { method: 'PATCH' }
    );
  },

  async markAllRead(): Promise<{ updatedCount: number; unreadCount: number }> {
    return apiRequest<{ updatedCount: number; unreadCount: number }>(
      'notifications',
      '/notifications/read-all',
      { method: 'PATCH' }
    );
  },

  async getPreferences(): Promise<NotificationPreferences> {
    return apiRequest<NotificationPreferences>('notifications', '/preferences');
  },

  async updatePreferences(
    patch: Partial<Pick<NotificationPreferences, 'emailDigest' | 'pushEnabled' | 'mutedTypes'>>
  ): Promise<NotificationPreferences> {
    return apiRequest<NotificationPreferences>('notifications', '/preferences', {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
  },

  async subscribeMobile(params: {
    token: string;
    platform: 'ios' | 'android';
    deviceName?: string;
  }): Promise<{ ok: boolean }> {
    return apiRequest<{ ok: boolean }>('notifications', '/notifications/mobile/subscribe', {
      method: 'POST',
      body: JSON.stringify(params),
    });
  },

  async unsubscribeMobile(token: string): Promise<{ ok: boolean; removed: boolean }> {
    return apiRequest<{ ok: boolean; removed: boolean }>(
      'notifications',
      '/notifications/mobile/subscribe',
      {
        method: 'DELETE',
        body: JSON.stringify({ token }),
      }
    );
  },
};
