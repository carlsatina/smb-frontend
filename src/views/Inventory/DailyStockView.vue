<template>
    <section class="ds-page">
        <PullToRefresh :on-refresh="reload" :disabled="isLoading" />

        <div class="ds-shell">
            <header class="ds-header">
                <button v-if="canViewInventory" type="button" class="back-link" @click="goTo('inventory')">
                    <mdicon name="arrow-left" size="15" />
                    Inventory
                </button>
                <div class="ds-title">
                    <h1>Daily Stock</h1>
                    <p v-if="canSeeSystem">
                        Start, delivered, used and counted stock for each day at {{ storeLabel }}. Counts never change
                        stock until you adjust them.
                    </p>
                    <p v-else>Count what's on the shelf at closing. Leave an item blank if you didn't count it.</p>
                </div>
            </header>

            <div class="ds-toolbar">
                <div class="date-nav" role="group" aria-label="Day">
                    <button type="button" class="icon-button" :disabled="!canGoBack || isLoading" aria-label="Previous day" @click="shiftDay(-1)">
                        <mdicon name="chevron-left" size="18" />
                    </button>
                    <input
                        type="date"
                        class="date-input"
                        :value="date"
                        :max="today || undefined"
                        :min="minDate || undefined"
                        aria-label="Day to count"
                        @change="onDateInput"
                    />
                    <button type="button" class="icon-button" :disabled="!canGoForward || isLoading" aria-label="Next day" @click="shiftDay(1)">
                        <mdicon name="chevron-right" size="18" />
                    </button>
                    <button v-if="date && today && date !== today" type="button" class="link-button" @click="setDate(today)">Today</button>
                </div>

                <div class="tabs" role="tablist" aria-label="Category">
                    <button
                        v-for="tab in tabs"
                        :key="tab.key"
                        type="button"
                        role="tab"
                        class="tab"
                        :class="{ active: category === tab.key }"
                        :aria-selected="category === tab.key"
                        @click="setCategory(tab.key)"
                    >
                        <mdicon :name="tab.icon" size="16" />
                        <span>{{ tab.label }}</span>
                        <span v-if="tabBadge(tab.key)" class="tab-badge" :class="`tab-badge--${tabBadge(tab.key)!.tone}`">
                            {{ tabBadge(tab.key)!.label }}
                        </span>
                    </button>
                </div>
            </div>

            <div v-if="loadError" class="alert alert--error">{{ loadError }}</div>

            <SkeletonLoader v-if="isLoading && !day" variant="table" :count="6" />

            <template v-else-if="day">
                <!-- Status + summary -->
                <div class="status-row">
                    <div class="status-chip" :class="day.count ? 'status-chip--done' : 'status-chip--pending'">
                        <mdicon :name="day.count ? 'check-circle-outline' : 'clock-outline'" size="16" />
                        <span v-if="day.count">
                            Counted by {{ personName(day.count.countedBy) }} at {{ formatTime(day.count.updatedAt) }}
                        </span>
                        <span v-else>Not counted yet</span>
                    </div>
                    <span v-if="canSeeSystem && category !== 'SUPPLY'" class="muted small">
                        Flagged when off by more than {{ formatQty(day.thresholdPct ?? 5) }}% (or an item's own limit).
                    </span>
                    <span v-else-if="canSeeSystem" class="muted small">
                        Supplies aren't flagged: nothing deducts them automatically, so a shortfall is what was used.
                    </span>
                </div>

                <div v-if="canSeeSystem && day.summary" class="kpis">
                    <div class="kpi">
                        <span class="kpi-value">{{ day.summary.counted }}<small>/{{ day.items.length }}</small></span>
                        <span class="kpi-label">Items counted</span>
                    </div>
                    <template v-if="category !== 'SUPPLY'">
                        <div class="kpi" :class="{ 'kpi--danger': day.summary.open > 0 }">
                            <span class="kpi-value">{{ day.summary.flagged }}</span>
                            <span class="kpi-label">
                                Discrepancies<template v-if="day.summary.flagged"> · {{ day.summary.open }} open</template>
                            </span>
                        </div>
                        <div class="kpi">
                            <span class="kpi-value negative">{{ formatMoney(day.summary.shortValue) }}</span>
                            <span class="kpi-label">Short (at cost)</span>
                        </div>
                        <div class="kpi">
                            <span class="kpi-value positive">{{ formatMoney(day.summary.surplusValue) }}</span>
                            <span class="kpi-label">Surplus (at cost)</span>
                        </div>
                    </template>
                    <div v-else class="kpi">
                        <span class="kpi-value">{{ formatMoney(supplyUsedValue) }}</span>
                        <span class="kpi-label">Used since last count (at cost)</span>
                    </div>
                </div>

                <form class="panel" @submit.prevent="submit">
                    <div v-if="formError" class="alert alert--error">{{ formError }}</div>

                    <div v-if="day.items.length === 0" class="empty-state">
                        <mdicon name="clipboard-text-outline" size="32" />
                        <p>No {{ currentTab.label.toLowerCase() }} to count.</p>
                        <span v-if="category === 'PRODUCT'">Only ready-made products are counted; recipe products are tracked through their ingredients.</span>
                        <span v-else>Add items with the {{ currentTab.singular }} category on Items &amp; Supplies.</span>
                    </div>

                    <template v-else>
                        <div class="search-wrap">
                            <mdicon name="magnify" size="16" class="search-icon" />
                            <input v-model="search" type="search" :placeholder="`Search ${currentTab.label.toLowerCase()}…`" aria-label="Search items" />
                        </div>

                        <div class="table-wrap">
                            <table class="ds-table" :class="{ 'ds-table--blind': !canSeeSystem }">
                                <thead>
                                    <tr>
                                        <th>Item</th>
                                        <template v-if="canSeeSystem">
                                            <th class="num">Start</th>
                                            <th class="num">Delivered</th>
                                            <th class="num">Used</th>
                                            <th v-if="hasOther" class="num" title="Adjustments and transfers out">Other</th>
                                            <th class="num">Expected</th>
                                        </template>
                                        <th class="num col-input">Count</th>
                                        <template v-if="canSeeSystem">
                                            <th class="num" title="Count minus system stock: everything not yet adjusted">Total gap</th>
                                            <th class="num th-wrap" :title="category === 'SUPPLY' ? 'Used since the last count' : 'Gap that is new since the last count. Flags use this.'">
                                                {{ category === 'SUPPLY' ? 'Used since last count' : 'New since last count' }}
                                            </th>
                                            <th class="col-status"></th>
                                        </template>
                                    </tr>
                                </thead>
                                <tbody>
                                    <template v-for="item in visibleItems" :key="item.itemId">
                                        <tr :class="rowClass(item)">
                                            <td class="col-name" data-label="Item">
                                                <div class="item-name">{{ item.name }}</div>
                                                <div class="item-unit">{{ item.unit }}</div>
                                                <div v-if="item.active === false" class="chip chip--muted">Inactive</div>
                                            </td>
                                            <template v-if="canSeeSystem">
                                                <td class="num" data-label="Start">{{ formatQty(item.startQty) }}</td>
                                                <td class="num" data-label="Delivered">{{ signedOrDash(item.deliveredQty, true) }}</td>
                                                <td class="num" data-label="Used">{{ item.usedQty ? formatQty(item.usedQty) : '—' }}</td>
                                                <td v-if="hasOther" class="num" data-label="Other">{{ signedOrDash(item.otherQty) }}</td>
                                                <td class="num strong" data-label="Expected">
                                                    {{ formatQty(item.line ? item.line.expectedQty : item.endQty) }}
                                                </td>
                                            </template>
                                            <td class="num col-input" data-label="Count">
                                                <div class="unit-input">
                                                    <input
                                                        v-model="entries[item.itemId]"
                                                        type="number"
                                                        inputmode="decimal"
                                                        min="0"
                                                        step="any"
                                                        placeholder="—"
                                                        :disabled="!canEdit || isLocked(item)"
                                                        :title="isLocked(item) ? 'Already reconciled, so it can’t be recounted' : undefined"
                                                        :aria-label="`Count for ${item.name}`"
                                                    />
                                                    <span class="unit-suffix">{{ item.unit }}</span>
                                                </div>
                                            </td>
                                            <template v-if="canSeeSystem">
                                                <td class="num" data-label="Total gap">
                                                    <span v-if="isEdited(item)" class="muted" title="Save to compare">{{ previewGap(item) }}</span>
                                                    <span v-else-if="item.line" :class="toneOf(item.line.variance)">{{ signed(item.line.variance) }}</span>
                                                    <span v-else class="muted">—</span>
                                                </td>
                                                <td class="num" :data-label="category === 'SUPPLY' ? 'Used since last count' : 'New since last count'">
                                                    <div v-if="item.line && !isEdited(item)" class="cell-stack">
                                                        <span v-if="category === 'SUPPLY'">{{ item.line.newVariance < 0 ? formatQty(-item.line.newVariance) : '—' }}</span>
                                                        <span v-else :class="item.line.flagged ? toneOf(item.line.newVariance) : 'muted'">
                                                            {{ signed(item.line.newVariance) }}
                                                        </span>
                                                        <div v-if="item.line.flagged && item.line.value" class="cost-note">{{ formatMoney(item.line.value) }}</div>
                                                    </div>
                                                    <span v-else class="muted">—</span>
                                                </td>
                                                <td class="col-status" data-label="">
                                                    <template v-if="item.line && !isEdited(item)">
                                                        <span v-if="item.line.status === 'ADJUSTED'" class="chip chip--ok" :title="resolvedTitle(item.line)">Adjusted</span>
                                                        <span v-else-if="item.line.status === 'DISMISSED'" class="chip chip--muted" :title="resolvedTitle(item.line)">Dismissed</span>
                                                        <span v-else-if="item.line.superseded && item.line.variance !== 0" class="chip chip--muted" title="Counted again later. Adjust from the latest count.">Recounted later</span>
                                                        <button
                                                            v-else-if="canReconcile(item.line)"
                                                            type="button"
                                                            class="review-button"
                                                            :class="{ 'review-button--flagged': item.line.flagged }"
                                                            :aria-expanded="reviewingId === item.line.id"
                                                            @click="toggleReview(item.line.id)"
                                                        >
                                                            <mdicon v-if="item.line.flagged" name="alert-circle-outline" size="14" />
                                                            {{ item.line.flagged ? 'Review' : 'Adjust' }}
                                                        </button>
                                                        <span v-else-if="item.line.variance === 0" class="chip chip--ok">Matches</span>
                                                    </template>
                                                </td>
                                            </template>
                                        </tr>
                                        <tr v-if="canSeeSystem && item.line && reviewingId === item.line.id" class="review-row">
                                            <td :colspan="columnCount">
                                                <div class="review">
                                                    <p class="review-text">
                                                        <strong>{{ item.name }}</strong>: counted {{ formatQty(item.line.countedQty) }} {{ item.unit }},
                                                        system had {{ formatQty(item.line.expectedQty) }}.
                                                        <template v-if="item.line.newVariance !== item.line.variance">
                                                            Last count suggested {{ formatQty(item.line.baselineQty) }}, so
                                                            {{ signed(item.line.newVariance) }} {{ item.unit }} is new.
                                                        </template>
                                                        Adjusting posts {{ signed(item.line.variance) }} {{ item.unit }} so stock matches this count.
                                                    </p>
                                                    <input
                                                        v-model="reviewNote"
                                                        type="text"
                                                        maxlength="500"
                                                        class="review-note"
                                                        placeholder="Note (optional), e.g. confirmed with staff"
                                                        aria-label="Note"
                                                    />
                                                    <div class="review-actions">
                                                        <button type="button" class="ghost-button" :disabled="isResolving" @click="resolve(item.line.id, 'dismiss')">
                                                            Dismiss as miscount
                                                        </button>
                                                        <button type="button" class="primary-button" :disabled="isResolving" @click="resolve(item.line.id, 'adjust')">
                                                            {{ isResolving ? 'Saving…' : `Adjust stock ${signed(item.line.variance)} ${item.unit}` }}
                                                        </button>
                                                    </div>
                                                </div>
                                            </td>
                                        </tr>
                                    </template>
                                    <tr v-if="visibleItems.length === 0">
                                        <td :colspan="columnCount" class="muted center">No items match your search.</td>
                                    </tr>
                                </tbody>
                            </table>
                        </div>

                        <p v-if="canSeeSystem && category !== 'SUPPLY'" class="table-note">
                            <strong>Total gap</strong> is the count minus system stock, including older gaps nobody has
                            adjusted yet. <strong>New since last count</strong> is only what went missing (or turned up)
                            since the previous count; flags and alerts use this one. Adjusting stock posts the total gap.
                        </p>
                        <p v-else-if="canSeeSystem" class="table-note">
                            <strong>Used since last count</strong> is the previous count plus deliveries, minus today's count.
                        </p>

                        <label class="field">
                            <span>Note <em>(optional)</em></span>
                            <input v-model="note" type="text" maxlength="500" placeholder="e.g. Closing count" :disabled="!canEdit" />
                        </label>

                        <div class="submit-bar">
                            <div class="summary">
                                <strong>{{ enteredCount }}</strong> of {{ day.items.length }} counted
                                <template v-if="day.count && isDirty"> · unsaved changes</template>
                            </div>
                            <button type="submit" class="primary-button" :disabled="isSubmitDisabled">
                                {{ isSaving ? 'Saving…' : day.count ? 'Update count' : 'Save count' }}
                            </button>
                        </div>
                    </template>
                </form>
            </template>
        </div>

        <ConfirmModal
            :show="discardPrompt.show"
            title="Discard unsaved counts?"
            :message="discardMessage"
            confirm-text="Discard"
            cancel-text="Keep counting"
            variant="danger"
            @confirm="answerDiscard(true)"
            @cancel="answerDiscard(false)"
        />
    </section>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue';
import { onBeforeRouteLeave, onBeforeRouteUpdate, useRoute, useRouter } from 'vue-router';
import ConfirmModal from '@/components/ConfirmModal.vue';
import PullToRefresh from '@/components/PullToRefresh.vue';
import SkeletonLoader from '@/components/SkeletonLoader.vue';
import {
    adjustStockCountLine,
    DailyStock,
    DailyStockItem,
    dismissStockCountLine,
    getDailyStock,
    saveStockCount,
    StockCountCategory,
    StockCountLine,
} from '@/api/stockCounts';
import { useToast } from '@/composables/useToast';
import { useStoreContextStore } from '@/stores/storeContext';
import { canAccess } from '@/utils/roleAccess';

type Tab = { key: StockCountCategory; label: string; singular: string; icon: string };

const TABS: Tab[] = [
    { key: 'RAW_MATERIAL', label: 'Ingredients', singular: 'Raw material', icon: 'food-apple-outline' },
    { key: 'PACKAGING', label: 'Packaging', singular: 'Packaging', icon: 'package-variant' },
    { key: 'SUPPLY', label: 'Supplies', singular: 'Supply', icon: 'spray-bottle' },
    { key: 'PRODUCT', label: 'Products', singular: 'Ready-made', icon: 'shopping-outline' },
];
const CATEGORY_KEYS = TABS.map((tab) => tab.key);

const route = useRoute();
const router = useRouter();
const storeContext = useStoreContextStore();
const { showToast } = useToast();

const initialCategory = CATEGORY_KEYS.includes(route.query.category as StockCountCategory)
    ? (route.query.category as StockCountCategory)
    : 'RAW_MATERIAL';
const category = ref<StockCountCategory>(initialCategory);
const date = ref<string>(typeof route.query.date === 'string' ? route.query.date : '');
const today = ref('');
const days = reactive<Partial<Record<StockCountCategory, DailyStock>>>({});
// Per category, the count typed for each item (strings, as inputs give them).
const allEntries = reactive<Record<StockCountCategory, Record<string, string | number>>>({
    RAW_MATERIAL: {},
    PACKAGING: {},
    SUPPLY: {},
    PRODUCT: {},
});
const notes = reactive<Record<StockCountCategory, string>>({ RAW_MATERIAL: '', PACKAGING: '', SUPPLY: '', PRODUCT: '' });
const search = ref('');
const isLoading = ref(false);
const isSaving = ref(false);
const isResolving = ref(false);
const loadError = ref('');
const formError = ref('');
const reviewingId = ref<string | null>(null);
const reviewNote = ref('');

const tabs = TABS;
const currentTab = computed(() => TABS.find((tab) => tab.key === category.value)!);
const day = computed(() => days[category.value] ?? null);
const entries = computed(() => allEntries[category.value]);
const note = computed({
    get: () => notes[category.value],
    set: (value: string) => {
        notes[category.value] = value;
    },
});

const storeLabel = computed(() => storeContext.currentStore?.name || 'your store');
const canViewInventory = computed(() => canAccess(storeContext.currentStore, 'inventory'));
const canManage = computed(() => canAccess(storeContext.currentStore, 'inventoryAdjustments'));
const canSeeSystem = computed(() => Boolean(day.value?.canSeeSystem));
const canEdit = computed(() => !isSaving.value);
// A recount replaces only the items it includes; ones already adjusted or dismissed stay as they are.
const isLocked = (item: DailyStockItem) => Boolean(item.locked || (item.line && item.line.status !== 'OPEN'));

const addDays = (value: string, delta: number) => {
    const [y, m, d] = value.split('-').map(Number);
    return new Date(Date.UTC(y, m - 1, d + delta)).toISOString().slice(0, 10);
};
// Counters can count today and yesterday; managers can look back at any day.
const minDate = computed(() => (canManage.value || !today.value ? '' : addDays(today.value, -1)));
const canGoBack = computed(() => Boolean(date.value) && (!minDate.value || date.value > minDate.value));
const canGoForward = computed(() => Boolean(date.value && today.value) && date.value < today.value);

const visibleItems = computed(() => {
    const items = day.value?.items ?? [];
    const query = search.value.trim().toLowerCase();
    return query ? items.filter((item) => item.name.toLowerCase().includes(query)) : items;
});
const hasOther = computed(() => Boolean(day.value?.items.some((item) => item.otherQty)));
const columnCount = computed(() => (canSeeSystem.value ? (hasOther.value ? 10 : 9) : 2));

const supplyUsedValue = computed(() =>
    (day.value?.items ?? []).reduce((total, item) => {
        const line = item.line;
        if (!line || line.newVariance >= 0) return total;
        return total + -line.newVariance * (line.unitCost ?? 0);
    }, 0)
);

const parseEntry = (raw: string | number | null | undefined): number | null => {
    if (raw === '' || raw === undefined || raw === null) return null;
    const value = Number(raw);
    return Number.isFinite(value) && value >= 0 ? value : null;
};

/** Parsed entry in the current tab, or null when blank/invalid. */
const entryValue = (itemId: string): number | null => parseEntry(entries.value[itemId]);

const isEdited = (item: DailyStockItem) => entryValue(item.itemId) !== item.countedQty;

/** Whether a tab has typed counts or a note that haven't been saved. */
const isCategoryDirty = (key: StockCountCategory) => {
    const data = days[key];
    if (!data) return false;
    const typed = allEntries[key];
    return (
        data.items.some((item) => parseEntry(typed[item.itemId]) !== item.countedQty) ||
        (notes[key] || '') !== (data.count?.note ?? '')
    );
};
const isDirty = computed(() => isCategoryDirty(category.value));
const dirtyCategories = computed(() => CATEGORY_KEYS.filter(isCategoryDirty));
const enteredCount = computed(() => (day.value?.items ?? []).filter((item) => entryValue(item.itemId) !== null).length);
const hasInvalidEntry = computed(() =>
    (day.value?.items ?? []).some((item) => {
        const raw = entries.value[item.itemId];
        return raw !== '' && raw !== undefined && raw !== null && entryValue(item.itemId) === null;
    })
);
const isSubmitDisabled = computed(
    () => !canEdit.value || enteredCount.value === 0 || !isDirty.value || hasInvalidEntry.value
);

const round = (value: number) => Math.round(value * 10000) / 10000;

const previewGap = (item: DailyStockItem) => {
    const value = entryValue(item.itemId);
    if (value === null || item.endQty === undefined) return '—';
    return signed(round(value - item.endQty));
};

const rowClass = (item: DailyStockItem) => ({
    'row-flagged': Boolean(item.line?.flagged && item.line.status === 'OPEN' && !isEdited(item)),
    'row-edited': isEdited(item) && entryValue(item.itemId) !== null,
});

const canReconcile = (line: StockCountLine) =>
    canManage.value && line.status === 'OPEN' && !line.superseded && line.variance !== 0;

const tabBadge = (key: StockCountCategory): { label: string; tone: string } | null => {
    const data = days[key];
    if (!data) return null;
    if (data.canSeeSystem && data.summary?.open) return { label: String(data.summary.open), tone: 'danger' };
    if (data.count) return { label: '✓', tone: 'done' };
    return null;
};

const fillEntries = (key: StockCountCategory, data: DailyStock) => {
    const next: Record<string, string | number> = {};
    data.items.forEach((item) => {
        next[item.itemId] = item.countedQty ?? '';
    });
    allEntries[key] = next;
    notes[key] = data.count?.note ?? '';
};

const errorMessage = (error: unknown, fallback: string) => {
    const body = (error as { body?: { error?: { message?: string } } })?.body;
    return body?.error?.message || fallback;
};

// Loads can overlap (a store switch and a date change from a notification link);
// only the newest one may write to the page.
let requestSeq = 0;

/**
 * Loads all four tabs for the current date. With keepTyped (a refresh of the same
 * day), tabs with unsaved counts keep what was typed.
 */
const loadAll = async (options: { keepTyped?: boolean } = {}) => {
    const storeId = storeContext.currentStoreId;
    if (!storeId) return;
    const seq = ++requestSeq;
    const requestedDate = date.value;
    isLoading.value = true;
    loadError.value = '';
    formError.value = '';
    reviewingId.value = null;
    try {
        const results = await Promise.all(
            CATEGORY_KEYS.map((key) => getDailyStock(storeId, { date: requestedDate || undefined, category: key }))
        );
        if (seq !== requestSeq) return;
        results.forEach((data, index) => {
            const key = CATEGORY_KEYS[index];
            const keep = options.keepTyped && isCategoryDirty(key);
            days[key] = data;
            if (!keep) fillEntries(key, data);
        });
        today.value = results[0].today;
        if (!date.value) date.value = results[0].date;
    } catch (error) {
        if (seq === requestSeq) loadError.value = errorMessage(error, 'Unable to load daily stock.');
    } finally {
        if (seq === requestSeq) isLoading.value = false;
    }
};

const reloadCategory = async (key: StockCountCategory) => {
    const storeId = storeContext.currentStoreId;
    if (!storeId) return;
    const seq = requestSeq;
    const data = await getDailyStock(storeId, { date: date.value, category: key });
    if (seq !== requestSeq) return;
    days[key] = data;
    fillEntries(key, data);
};

const reload = () => loadAll({ keepTyped: true });

// ── Unsaved counts: ask before anything throws them away ──
const discardPrompt = reactive<{ show: boolean; resolve: ((ok: boolean) => void) | null }>({ show: false, resolve: null });
const discardMessage = computed(() => {
    const labels = dirtyCategories.value.map((key) => TABS.find((tab) => tab.key === key)!.label);
    return `You have counts on ${labels.join(', ')} that aren't saved yet. They'll be lost if you leave.`;
});
const confirmDiscard = (): Promise<boolean> => {
    if (dirtyCategories.value.length === 0) return Promise.resolve(true);
    return new Promise((resolve) => {
        discardPrompt.resolve = resolve;
        discardPrompt.show = true;
    });
};
const answerDiscard = (ok: boolean) => {
    discardPrompt.show = false;
    discardPrompt.resolve?.(ok);
    discardPrompt.resolve = null;
};

onBeforeRouteLeave(() => confirmDiscard());
// Another store, or a notification link to another day, replaces what's on screen.
onBeforeRouteUpdate(async (to, from) => {
    const changesStore = to.params.storeId !== from.params.storeId;
    const changesDay = changesStore || (to.query.date && to.query.date !== date.value);
    if (!changesDay || (await confirmDiscard())) return true;
    // The app's router guard already switched the current store to the new URL's; put it back.
    if (changesStore) storeContext.setCurrentStore(from.params.storeId as string);
    return false;
});

const warnBeforeUnload = (event: BeforeUnloadEvent) => {
    if (dirtyCategories.value.length === 0) return;
    event.preventDefault();
    event.returnValue = '';
};

const syncQuery = () => {
    router.replace({ query: { ...route.query, date: date.value || undefined, category: category.value } });
};

const setDate = async (value: string) => {
    if (!value || value === date.value) return false;
    if (today.value && value > today.value) return false;
    if (minDate.value && value < minDate.value) return false;
    if (!(await confirmDiscard())) return false;
    date.value = value;
    // Already confirmed; the route-update guard sees the new date and lets it through.
    syncQuery();
    loadAll();
    return true;
};

const onDateInput = async (event: Event) => {
    const input = event.target as HTMLInputElement;
    if (!(await setDate(input.value))) input.value = date.value;
};
const shiftDay = (delta: number) => date.value && setDate(addDays(date.value, delta));

const setCategory = (key: StockCountCategory) => {
    if (category.value === key) return;
    category.value = key;
    search.value = '';
    formError.value = '';
    reviewingId.value = null;
    syncQuery();
};

const submit = async () => {
    const storeId = storeContext.currentStoreId;
    const data = day.value;
    if (!storeId || !data || isSubmitDisabled.value) return;
    formError.value = '';
    isSaving.value = true;
    const key = category.value;
    try {
        const counts = data.items
            .filter((item) => entryValue(item.itemId) !== null)
            .map((item) => ({ itemId: item.itemId, countedQty: entryValue(item.itemId)! }));
        const result = await saveStockCount(storeId, {
            date: data.date,
            category: key,
            note: notes[key].trim() || null,
            counts,
        });
        days[key] = result;
        fillEntries(key, result);
        if (result.canSeeSystem && result.summary?.flagged) {
            showToast(`Count saved. ${result.summary.flagged} ${result.summary.flagged === 1 ? 'discrepancy' : 'discrepancies'} flagged.`, 'info');
        } else {
            showToast('Count saved.');
        }
    } catch (error) {
        formError.value = errorMessage(error, 'Unable to save the count.');
    } finally {
        isSaving.value = false;
    }
};

const toggleReview = (lineId: string) => {
    reviewingId.value = reviewingId.value === lineId ? null : lineId;
    reviewNote.value = '';
};

const resolve = async (lineId: string, action: 'adjust' | 'dismiss') => {
    const storeId = storeContext.currentStoreId;
    if (!storeId || isResolving.value) return;
    isResolving.value = true;
    formError.value = '';
    try {
        if (action === 'adjust') {
            const result = await adjustStockCountLine(storeId, lineId, reviewNote.value.trim());
            showToast(`Stock adjusted by ${signed(result.qtyDelta)}.`);
        } else {
            await dismissStockCountLine(storeId, lineId, reviewNote.value.trim());
            showToast('Marked as a miscount. Stock unchanged.');
        }
        reviewingId.value = null;
        await reloadCategory(category.value);
    } catch (error) {
        formError.value = errorMessage(error, 'Unable to update this count.');
    } finally {
        isResolving.value = false;
    }
};

const goTo = (path: string) => {
    if (!storeContext.currentStoreId) return;
    router.push(`/stores/${storeContext.currentStoreId}/${path}`);
};

// Quantities and gaps are kept to 4 decimals; showing fewer would turn a flagged 0.0034 kg into "0".
const formatQty = (value: number | null | undefined) => {
    const n = Number(value ?? 0);
    if (!Number.isFinite(n)) return '0';
    return n.toLocaleString(undefined, { maximumFractionDigits: 4 });
};
const signed = (value: number) => (value > 0 ? `+${formatQty(value)}` : value < 0 ? `−${formatQty(-value)}` : '0');
const signedOrDash = (value: number | undefined, plus = false) => {
    if (!value) return '—';
    return plus && value > 0 ? `+${formatQty(value)}` : signed(value);
};
const toneOf = (value: number) => (value < 0 ? 'negative' : value > 0 ? 'positive' : 'muted');

const formatMoney = (value: number) => {
    const currency = storeContext.currentStore?.currency || 'PHP';
    try {
        return new Intl.NumberFormat(undefined, { style: 'currency', currency }).format(value || 0);
    } catch {
        return new Intl.NumberFormat(undefined, { style: 'currency', currency: 'PHP' }).format(value || 0);
    }
};

const formatTime = (value: string) => {
    const parsed = new Date(value);
    if (Number.isNaN(parsed.getTime())) return value;
    return parsed.toLocaleString(undefined, {
        month: 'short',
        day: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
        timeZone: storeContext.currentStore?.timezone || 'Asia/Manila',
    });
};

const personName = (person: { fullName?: string | null; email: string } | null) =>
    person?.fullName || person?.email || 'someone';

const resolvedTitle = (line: StockCountLine) =>
    [`By ${personName(line.resolvedBy)}`, line.resolvedAt ? formatTime(line.resolvedAt) : '', line.resolutionNote || '']
        .filter(Boolean)
        .join(' · ');

// The store whose data is on screen. Reloads wait until the URL names the new
// store, so a navigation cancelled by the unsaved-counts prompt changes nothing.
let loadedStoreId: string | null = null;

const loadForRoute = async () => {
    const routeStoreId = route.params.storeId as string | undefined;
    if (!routeStoreId || routeStoreId !== storeContext.currentStoreId || routeStoreId === loadedStoreId) return;
    loadedStoreId = routeStoreId;
    date.value = typeof route.query.date === 'string' ? route.query.date : '';
    await loadAll();
};

onMounted(async () => {
    window.addEventListener('beforeunload', warnBeforeUnload);
    await storeContext.fetchStores();
    const routeStoreId = route.params.storeId as string | undefined;
    if (routeStoreId && routeStoreId !== storeContext.currentStoreId) {
        storeContext.setCurrentStore(routeStoreId);
    }
    await loadForRoute();
});

onBeforeUnmount(() => window.removeEventListener('beforeunload', warnBeforeUnload));

watch(
    () => route.params.storeId,
    (value) => {
        const storeId = value as string | undefined;
        if (storeId && storeId !== storeContext.currentStoreId) {
            storeContext.setCurrentStore(storeId);
        }
        loadForRoute();
    }
);

watch(() => storeContext.currentStoreId, loadForRoute);

// Opening a notification link while already on this store only changes the query.
watch(
    () => [route.query.date, route.query.category],
    ([nextDate, nextCategory]) => {
        if (typeof nextCategory === 'string' && CATEGORY_KEYS.includes(nextCategory as StockCountCategory)) {
            category.value = nextCategory as StockCountCategory;
        }
        if (route.params.storeId !== loadedStoreId) return; // loadForRoute handles store changes
        if (typeof nextDate === 'string' && nextDate && nextDate !== date.value) {
            date.value = nextDate;
            loadAll();
        }
    }
);
</script>

<style scoped>
.ds-page {
    --c-text: #0f172a;
    --c-muted: #64748b;
    --c-accent: #0d9488;
    --c-accent-dark: #0f766e;
    --c-border: #e2e8f0;
    --c-surface: #ffffff;
    --c-bg: #f6f8f9;
    --c-warn: #b45309;
    --c-danger: #dc2626;
    --c-positive: #15803d;
    min-height: 100vh;
    padding: 1rem 1.5rem 2rem;
    background: var(--c-bg);
    color: var(--c-text);
    font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
}

.ds-shell {
    max-width: 1280px;
    margin: 0 auto;
    display: flex;
    flex-direction: column;
    gap: 0.85rem;
}

.ds-header { display: flex; flex-direction: column; }
.back-link {
    display: inline-flex;
    align-items: center;
    gap: 0.25rem;
    border: none;
    background: none;
    padding: 0;
    margin-bottom: 0.2rem;
    font: inherit;
    font-size: 0.78rem;
    font-weight: 600;
    color: var(--c-muted);
    cursor: pointer;
    align-self: flex-start;
}
.back-link:hover { color: var(--c-accent-dark); }
.ds-title h1 { margin: 0; font-size: 1.6rem; font-weight: 700; letter-spacing: -0.02em; }
.ds-title p { margin: 0.25rem 0 0; color: var(--c-muted); font-size: 0.9rem; max-width: 70ch; }

.ds-toolbar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0.75rem;
}

.date-nav { display: flex; align-items: center; gap: 0.35rem; }
.date-input {
    padding: 0.45rem 0.6rem;
    border: 1px solid var(--c-border);
    border-radius: 10px;
    background: var(--c-surface);
    font: inherit;
    font-size: 0.875rem;
}
.icon-button {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 2.1rem;
    height: 2.1rem;
    border: 1px solid var(--c-border);
    border-radius: 10px;
    background: var(--c-surface);
    color: var(--c-text);
    cursor: pointer;
}
.icon-button:disabled { opacity: 0.4; cursor: not-allowed; }

.tabs {
    display: inline-flex;
    gap: 0.25rem;
    padding: 0.25rem;
    background: var(--c-surface);
    border: 1px solid var(--c-border);
    border-radius: 12px;
    overflow-x: auto;
}
.tab {
    display: inline-flex;
    align-items: center;
    gap: 0.35rem;
    border: none;
    background: transparent;
    padding: 0.5rem 0.85rem;
    border-radius: 9px;
    font: inherit;
    font-size: 0.85rem;
    font-weight: 600;
    color: var(--c-muted);
    cursor: pointer;
    white-space: nowrap;
}
.tab.active { background: var(--c-accent); color: #fff; }
.tab-badge {
    min-width: 1.15rem;
    padding: 0 0.35rem;
    border-radius: 999px;
    font-size: 0.7rem;
    line-height: 1.15rem;
    text-align: center;
}
.tab-badge--danger { background: var(--c-danger); color: #fff; }
.tab-badge--done { background: #dcfce7; color: var(--c-positive); }
.tab.active .tab-badge--done { background: rgba(255, 255, 255, 0.25); color: #fff; }

.status-row { display: flex; flex-wrap: wrap; align-items: center; gap: 0.75rem; }
.status-chip {
    display: inline-flex;
    align-items: center;
    gap: 0.35rem;
    padding: 0.3rem 0.7rem;
    border-radius: 999px;
    font-size: 0.8rem;
    font-weight: 600;
}
.status-chip--done { background: #dcfce7; color: var(--c-positive); }
.status-chip--pending { background: #fef3c7; color: var(--c-warn); }

.kpis { display: grid; grid-template-columns: repeat(auto-fit, minmax(160px, 1fr)); gap: 0.6rem; }
.kpi {
    display: flex;
    flex-direction: column;
    gap: 0.15rem;
    padding: 0.75rem 0.9rem;
    background: var(--c-surface);
    border: 1px solid var(--c-border);
    border-radius: 12px;
}
.kpi--danger { border-color: #fecaca; background: #fef2f2; }
.kpi-value { font-size: 1.25rem; font-weight: 700; font-variant-numeric: tabular-nums; }
.kpi-value small { font-size: 0.85rem; color: var(--c-muted); font-weight: 600; }
.kpi-label { font-size: 0.75rem; color: var(--c-muted); font-weight: 600; }

.panel {
    background: var(--c-surface);
    border: 1px solid var(--c-border);
    border-radius: 14px;
    padding: 1.1rem 1.25rem;
    display: flex;
    flex-direction: column;
    gap: 0.85rem;
    min-width: 0;
}

.alert { padding: 0.65rem 0.85rem; border-radius: 10px; font-size: 0.85rem; }
.alert--error { background: #fef2f2; color: #b91c1c; border: 1px solid #fecaca; }
.alert--info { background: #f0f9ff; color: #075985; border: 1px solid #bae6fd; }

.empty-state {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 0.4rem;
    padding: 2rem 1rem;
    text-align: center;
    color: var(--c-muted);
}
.empty-state p { margin: 0; font-weight: 600; color: var(--c-text); }
.empty-state span { font-size: 0.85rem; max-width: 50ch; }

.search-wrap { position: relative; max-width: 320px; }
.search-wrap input {
    width: 100%;
    padding: 0.55rem 0.75rem 0.55rem 2rem;
    border: 1px solid var(--c-border);
    border-radius: 10px;
    font: inherit;
    font-size: 0.875rem;
    box-sizing: border-box;
}
.search-icon { position: absolute; left: 0.6rem; top: 50%; transform: translateY(-50%); color: var(--c-muted); }

.table-wrap { overflow-x: auto; }
.ds-table { width: 100%; border-collapse: collapse; font-size: 0.875rem; }
.ds-table th {
    text-align: left;
    font-size: 0.7rem;
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 0.04em;
    color: var(--c-muted);
    padding: 0.5rem 0.6rem;
    border-bottom: 1px solid var(--c-border);
    white-space: nowrap;
}
.ds-table td { padding: 0.55rem 0.6rem; border-bottom: 1px solid var(--c-border); vertical-align: middle; }
.ds-table .num { text-align: right; white-space: nowrap; font-variant-numeric: tabular-nums; }
.ds-table th.th-wrap { white-space: normal; width: 7.5rem; line-height: 1.3; }
.ds-table--blind { max-width: 560px; }
.row-flagged { background: #fef2f2; }
.row-flagged .col-name { box-shadow: inset 3px 0 0 var(--c-danger); }
.row-edited { background: rgba(13, 148, 136, 0.05); }
.item-name { font-weight: 600; }
.strong { font-weight: 600; }
.item-unit { color: var(--c-muted); font-size: 0.75rem; }

.chip {
    display: inline-block;
    padding: 0.1rem 0.5rem;
    border-radius: 999px;
    font-size: 0.72rem;
    font-weight: 600;
    white-space: nowrap;
}
.chip--muted { background: #f1f5f9; color: var(--c-muted); }
.chip--ok { background: #dcfce7; color: var(--c-positive); }

.col-input { width: 150px; }
.col-status { width: 1%; white-space: nowrap; text-align: right; }
.unit-input { display: flex; align-items: center; gap: 0.35rem; justify-content: flex-end; }
.unit-input input {
    width: 90px;
    padding: 0.45rem 0.55rem;
    border: 1px solid var(--c-border);
    border-radius: 8px;
    font: inherit;
    text-align: right;
}
.unit-input input:focus { outline: 2px solid rgba(13, 148, 136, 0.35); border-color: var(--c-accent); }
.unit-suffix { color: var(--c-muted); font-size: 0.8rem; min-width: 1.5rem; text-align: left; }

.review-button {
    display: inline-flex;
    align-items: center;
    gap: 0.25rem;
    border: 1px solid var(--c-border);
    background: var(--c-surface);
    padding: 0.3rem 0.65rem;
    border-radius: 8px;
    font: inherit;
    font-size: 0.78rem;
    font-weight: 600;
    cursor: pointer;
}
.review-button--flagged { border-color: #fca5a5; color: var(--c-danger); }
.review-row td { background: #fff7f7; }
.review { display: flex; flex-direction: column; gap: 0.6rem; padding: 0.25rem 0; }
.review-text { margin: 0; font-size: 0.85rem; }
.review-note {
    padding: 0.5rem 0.7rem;
    border: 1px solid var(--c-border);
    border-radius: 10px;
    font: inherit;
    font-size: 0.85rem;
    max-width: 480px;
}
.review-actions { display: flex; gap: 0.5rem; flex-wrap: wrap; }

.cost-note { color: var(--c-muted); font-size: 0.72rem; }
.table-note { margin: 0; font-size: 0.78rem; color: var(--c-muted); max-width: 90ch; line-height: 1.45; }
.table-note strong { color: var(--c-text); font-weight: 600; }
.cell-stack { display: flex; flex-direction: column; align-items: flex-end; }
.muted { color: var(--c-muted); }
.small { font-size: 0.8rem; }
.center { text-align: center; }
.positive { color: var(--c-positive); font-weight: 600; }
.negative { color: var(--c-danger); font-weight: 600; }

.field { display: flex; flex-direction: column; gap: 0.3rem; font-size: 0.8rem; font-weight: 600; }
.field em { font-style: normal; font-weight: 400; color: var(--c-muted); }
.field input {
    padding: 0.55rem 0.75rem;
    border: 1px solid var(--c-border);
    border-radius: 10px;
    font: inherit;
    font-weight: 400;
    font-size: 0.875rem;
    max-width: 480px;
}

.submit-bar { display: flex; align-items: center; justify-content: space-between; gap: 0.75rem; flex-wrap: wrap; }
.summary { font-size: 0.85rem; color: var(--c-muted); }
.summary strong { color: var(--c-text); }

.primary-button {
    border: none;
    background: var(--c-accent);
    color: #fff;
    padding: 0.65rem 1.25rem;
    border-radius: 10px;
    font: inherit;
    font-weight: 600;
    font-size: 0.875rem;
    cursor: pointer;
}
.primary-button:hover:not(:disabled) { background: var(--c-accent-dark); }
.primary-button:disabled { opacity: 0.5; cursor: not-allowed; }
.ghost-button {
    border: 1px solid var(--c-border);
    background: var(--c-surface);
    padding: 0.6rem 1rem;
    border-radius: 10px;
    font: inherit;
    font-weight: 600;
    font-size: 0.85rem;
    cursor: pointer;
}
.ghost-button:disabled { opacity: 0.5; cursor: not-allowed; }
.link-button {
    border: none;
    background: none;
    padding: 0 0.25rem;
    font: inherit;
    font-size: 0.82rem;
    font-weight: 600;
    color: var(--c-accent-dark);
    cursor: pointer;
}

@media (max-width: 640px) {
    .ds-page { padding: 1rem 1rem 2.5rem; }
    .ds-title h1 { font-size: 1.4rem; }
    .tabs { align-self: stretch; }
    .panel { padding: 1rem; }
    .search-wrap { max-width: none; }

    /* Table → cards */
    .ds-table thead { display: none; }
    .ds-table, .ds-table tbody, .ds-table tr, .ds-table td { display: block; width: 100%; box-sizing: border-box; }
    .ds-table tr { padding: 0.6rem 0; border-bottom: 1px solid var(--c-border); }
    .ds-table td { border: none; padding: 0.2rem 0; display: flex; justify-content: space-between; align-items: center; gap: 0.75rem; }
    .ds-table td[data-label]::before {
        content: attr(data-label);
        font-size: 0.75rem;
        color: var(--c-muted);
        font-weight: 600;
    }
    .ds-table td.col-name { display: block; }
    .ds-table td.col-name::before, .ds-table td.col-status::before { content: none; }
    .ds-table td.col-status { justify-content: flex-end; }
    .ds-table td.center { display: block; }
    .row-flagged .col-name { box-shadow: none; }
    .col-input { width: auto; }
    .review-row td { display: block; }
    .submit-bar .primary-button { width: 100%; }
}
</style>
