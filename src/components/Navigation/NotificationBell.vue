<template>
    <div ref="rootRef" class="nb">
        <button
            type="button"
            class="nb__btn"
            :aria-label="unreadCount ? `Notifications, ${unreadCount} unread` : 'Notifications'"
            :aria-expanded="isOpen"
            @click="toggle"
        >
            <mdicon :name="unreadCount ? 'bell-badge-outline' : 'bell-outline'" size="18" />
            <span v-if="unreadCount" class="nb__count">{{ unreadCount > 99 ? '99+' : unreadCount }}</span>
        </button>

        <Transition name="dropdown">
            <div v-if="isOpen" class="nb__panel" role="dialog" aria-label="Notifications">
                <div class="nb__head">
                    <strong>Notifications</strong>
                    <button v-if="unreadCount" type="button" class="nb__link" @click="readAll">Mark all read</button>
                </div>
                <p v-if="notifications.length === 0" class="nb__empty">You're all caught up.</p>
                <ul v-else class="nb__list">
                    <li v-for="item in notifications" :key="item.id">
                        <button type="button" class="nb__item" :class="{ 'nb__item--unread': !item.readAt }" @click="open(item)">
                            <span class="nb__dot" aria-hidden="true"></span>
                            <span class="nb__text">
                                <span class="nb__title">{{ item.title }}</span>
                                <span class="nb__body">{{ item.body }}</span>
                                <span class="nb__time">{{ formatWhen(item.createdAt) }}</span>
                            </span>
                        </button>
                    </li>
                </ul>
            </div>
        </Transition>
    </div>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { onClickOutside } from '@vueuse/core';
import { useRoute, useRouter } from 'vue-router';
import {
    AppNotification,
    listNotifications,
    markAllNotificationsRead,
    markNotificationRead,
} from '@/api/notifications';
import { useStoreContextStore } from '@/stores/storeContext';

// Discrepancies are raised the day they happen; a minute's delay is fine and
// keeps this to one light request per tab.
const POLL_MS = 60_000;

const router = useRouter();
const route = useRoute();
const storeContext = useStoreContextStore();

const rootRef = ref<HTMLElement | null>(null);
const isOpen = ref(false);
const notifications = ref<AppNotification[]>([]);
const unreadCount = ref(0);
let timer: ReturnType<typeof setInterval> | null = null;

const load = async () => {
    if (document.visibilityState === 'hidden') return;
    try {
        const data = await listNotifications({ silent: true });
        notifications.value = data.notifications;
        unreadCount.value = data.unreadCount;
    } catch {
        // The bell is secondary; a failed poll just waits for the next one.
    }
};

const toggle = () => {
    isOpen.value = !isOpen.value;
    if (isOpen.value) load();
};

onClickOutside(rootRef, () => {
    isOpen.value = false;
});

const open = async (item: AppNotification) => {
    isOpen.value = false;
    if (!item.readAt) {
        item.readAt = new Date().toISOString();
        unreadCount.value = Math.max(0, unreadCount.value - 1);
        markNotificationRead(item.id).catch(() => undefined);
    }
    // Navigate first: the router switches store from the URL, and a page with
    // unsaved work can still refuse to leave.
    if (item.link) router.push(item.link);
    else if (item.storeId !== storeContext.currentStoreId) storeContext.setCurrentStore(item.storeId);
};

const readAll = async () => {
    const now = new Date().toISOString();
    notifications.value.forEach((item) => {
        if (!item.readAt) item.readAt = now;
    });
    unreadCount.value = 0;
    await markAllNotificationsRead().catch(() => undefined);
};

const formatWhen = (value: string) => {
    const date = new Date(value);
    const minutes = Math.round((Date.now() - date.getTime()) / 60000);
    if (minutes < 1) return 'Just now';
    if (minutes < 60) return `${minutes} min ago`;
    if (minutes < 24 * 60) return `${Math.round(minutes / 60)} h ago`;
    return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
};

const onVisible = () => {
    if (document.visibilityState === 'visible') load();
};

onMounted(() => {
    load();
    timer = setInterval(load, POLL_MS);
    document.addEventListener('visibilitychange', onVisible);
});

onBeforeUnmount(() => {
    if (timer) clearInterval(timer);
    document.removeEventListener('visibilitychange', onVisible);
});

// Reconciling on Daily Stock marks alerts read on the server; pick that up on navigation.
watch(() => route.fullPath, load);
</script>

<style scoped>
.nb { position: relative; display: inline-flex; }

.nb__btn {
    position: relative;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 2rem;
    height: 2rem;
    border: none;
    border-radius: 8px;
    background: transparent;
    color: rgba(255, 255, 255, 0.8);
    cursor: pointer;
}
.nb__btn:hover { background: rgba(255, 255, 255, 0.08); color: #fff; }

.nb__count {
    position: absolute;
    top: 0.05rem;
    right: 0.05rem;
    min-width: 1rem;
    height: 1rem;
    padding: 0 0.25rem;
    border-radius: 999px;
    background: #ef4444;
    color: #fff;
    font-size: 0.62rem;
    font-weight: 700;
    line-height: 1rem;
    text-align: center;
    box-sizing: border-box;
}

.nb__panel {
    position: absolute;
    top: calc(100% + 0.5rem);
    right: 0;
    z-index: 200;
    width: min(360px, 92vw);
    max-height: 70vh;
    overflow-y: auto;
    background: #fff;
    color: #0f172a;
    border: 1px solid #e2e8f0;
    border-radius: 12px;
    box-shadow: 0 12px 32px rgba(15, 23, 42, 0.18);
}

.nb__head {
    position: sticky;
    top: 0;
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 0.7rem 0.9rem;
    background: #fff;
    border-bottom: 1px solid #e2e8f0;
    font-size: 0.875rem;
}

.nb__link {
    border: none;
    background: none;
    padding: 0;
    font: inherit;
    font-size: 0.78rem;
    font-weight: 600;
    color: #0f766e;
    cursor: pointer;
}

.nb__empty { margin: 0; padding: 1.25rem 0.9rem; color: #64748b; font-size: 0.85rem; text-align: center; }

.nb__list { list-style: none; margin: 0; padding: 0; }
.nb__list li + li { border-top: 1px solid #f1f5f9; }

.nb__item {
    display: flex;
    gap: 0.6rem;
    width: 100%;
    padding: 0.7rem 0.9rem;
    border: none;
    background: none;
    font: inherit;
    text-align: left;
    color: inherit;
    cursor: pointer;
}
.nb__item:hover { background: #f8fafc; }

.nb__dot {
    flex: none;
    width: 0.5rem;
    height: 0.5rem;
    margin-top: 0.35rem;
    border-radius: 999px;
    background: transparent;
}
.nb__item--unread .nb__dot { background: #ef4444; }

.nb__text { display: flex; flex-direction: column; gap: 0.15rem; min-width: 0; }
.nb__title { font-size: 0.82rem; font-weight: 700; }
.nb__item:not(.nb__item--unread) .nb__title { font-weight: 600; color: #475569; }
.nb__body { font-size: 0.8rem; color: #334155; line-height: 1.35; }
.nb__time { font-size: 0.72rem; color: #94a3b8; }
</style>
