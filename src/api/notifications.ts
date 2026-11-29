import { apiClient } from './client';

export type AppNotification = {
    id: string;
    storeId: string;
    store: { id: string; name: string };
    type: string;
    title: string;
    body: string;
    link: string | null;
    readAt: string | null;
    createdAt: string;
};

export const listNotifications = (options: { silent?: boolean } = {}) => {
    return apiClient.request<{ notifications: AppNotification[]; unreadCount: number }>('/api/v1/notifications', {
        silent: options.silent,
    });
};

export const markNotificationRead = (id: string) => {
    return apiClient.request<void>(`/api/v1/notifications/${id}/read`, { method: 'POST', silent: true });
};

export const markAllNotificationsRead = () => {
    return apiClient.request<void>('/api/v1/notifications/read-all', { method: 'POST', silent: true });
};
