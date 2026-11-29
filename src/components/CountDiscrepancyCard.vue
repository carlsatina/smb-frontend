<template>
    <section class="report-card report-card--wide cd">
        <div class="cd-header">
            <div>
                <h2>Count discrepancies</h2>
                <p>Daily Stock counts that were off by more than the threshold in this range</p>
            </div>
            <div class="cd-header-actions">
                <span v-if="data?.summary.open" class="cd-pill">{{ data.summary.open }} open</span>
                <RouterLink :to="`/stores/${storeContext.currentStoreId}/inventory/daily-stock`" class="cd-link">Daily Stock</RouterLink>
            </div>
        </div>

        <SkeletonLoader v-if="isLoading" variant="table" :rows="4" label="Loading count discrepancies…" />
        <p v-else-if="error" class="cd-error">{{ error }}</p>
        <div v-else-if="!data?.summary.flagged" class="cd-empty">
            No discrepancies in this range. Staff count at closing on Inventory → Daily Stock.
        </div>

        <template v-else>
            <div class="cd-metrics">
                <div class="cd-metric">
                    <span class="cd-metric-label">Flagged counts</span>
                    <strong>{{ data.summary.flagged }}</strong>
                    <span class="cd-metric-sub">{{ data.summary.open }} not reconciled yet</span>
                </div>
                <div class="cd-metric">
                    <span class="cd-metric-label">Short</span>
                    <strong class="cd-negative">{{ formatMoney(data.summary.shortValue) }}</strong>
                    <span class="cd-metric-sub">At cost</span>
                </div>
                <div class="cd-metric">
                    <span class="cd-metric-label">Surplus</span>
                    <strong class="cd-positive">{{ formatMoney(data.summary.surplusValue) }}</strong>
                    <span class="cd-metric-sub">At cost</span>
                </div>
            </div>

            <div class="cd-table-wrap">
                <table class="cd-table">
                    <thead>
                        <tr>
                            <th>Item</th>
                            <th>Category</th>
                            <th class="num">Times flagged</th>
                            <th class="num">Net gap</th>
                            <th class="num">Value</th>
                            <th class="num">Last flagged</th>
                        </tr>
                    </thead>
                    <tbody>
                        <tr v-for="item in data.items" :key="`${item.itemType}-${item.itemId}`">
                            <td class="cd-name">{{ item.name }}</td>
                            <td>{{ categoryLabel(item.category) }}</td>
                            <td class="num">{{ item.timesFlagged }}</td>
                            <td class="num" :class="toneOf(item.netQty)">{{ signed(item.netQty) }} {{ item.unit }}</td>
                            <td class="num" :class="toneOf(item.netValue)">{{ formatMoney(item.netValue) }}</td>
                            <td class="num">
                                <RouterLink
                                    :to="`/stores/${storeContext.currentStoreId}/inventory/daily-stock?date=${item.lastDate}&category=${item.category}`"
                                    class="cd-link"
                                >
                                    {{ formatDate(item.lastDate) }}
                                </RouterLink>
                            </td>
                        </tr>
                    </tbody>
                </table>
            </div>
            <p class="cd-footnote">Gaps are counted once, on the day they first appear, even if the stock isn't adjusted until later.</p>
        </template>
    </section>
</template>

<script setup lang="ts">
import { ref, watch } from 'vue';
import SkeletonLoader from '@/components/SkeletonLoader.vue';
import { getCountDiscrepancies, type CountDiscrepancies, type StockCountCategory } from '@/api/stockCounts';
import { useStoreContextStore } from '@/stores/storeContext';

const props = defineProps<{ from: string; to: string }>();

const storeContext = useStoreContextStore();
const data = ref<CountDiscrepancies | null>(null);
const isLoading = ref(false);
const error = ref('');
let requestSeq = 0;

const LABELS: Record<StockCountCategory, string> = {
    RAW_MATERIAL: 'Ingredient',
    PACKAGING: 'Packaging',
    SUPPLY: 'Supply',
    PRODUCT: 'Product',
};
const categoryLabel = (category: StockCountCategory) => LABELS[category] ?? category;

const load = async () => {
    const storeId = storeContext.currentStoreId;
    if (!storeId || !props.from || !props.to) return;
    const seq = ++requestSeq;
    isLoading.value = true;
    error.value = '';
    try {
        const result = await getCountDiscrepancies(storeId, { from: props.from, to: props.to });
        if (seq === requestSeq) data.value = result;
    } catch (err: any) {
        if (seq === requestSeq) error.value = err?.body?.error?.message || 'Unable to load count discrepancies.';
    } finally {
        if (seq === requestSeq) isLoading.value = false;
    }
};

watch(() => [storeContext.currentStoreId, props.from, props.to], load, { immediate: true });

const formatQty = (value: number) => Number(value || 0).toLocaleString(undefined, { maximumFractionDigits: 2 });
const signed = (value: number) => (value > 0 ? `+${formatQty(value)}` : value < 0 ? `−${formatQty(-value)}` : '0');
const toneOf = (value: number) => (value < 0 ? 'cd-negative' : value > 0 ? 'cd-positive' : '');

const formatMoney = (value: number) => {
    const currency = storeContext.currentStore?.currency || 'PHP';
    try {
        return new Intl.NumberFormat(undefined, { style: 'currency', currency }).format(value || 0);
    } catch {
        return new Intl.NumberFormat(undefined, { style: 'currency', currency: 'PHP' }).format(value || 0);
    }
};

const formatDate = (value: string) => {
    const [y, m, d] = value.split('-').map(Number);
    return new Date(y, m - 1, d).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
};
</script>

<style scoped>
.cd { display: flex; flex-direction: column; gap: 0.85rem; }

.cd-header { display: flex; justify-content: space-between; align-items: flex-start; gap: 0.75rem; flex-wrap: wrap; }
/* Same as the dashboard's card headers (its styles are scoped). */
.cd-header h2 { font-size: 1rem; font-weight: 700; color: var(--c-text); margin: 0 0 0.2rem; }
.cd-header p { margin: 0; color: var(--c-muted); font-size: 0.82rem; }
.cd-header-actions { display: flex; align-items: center; gap: 0.6rem; }

.cd-pill {
    padding: 0.15rem 0.6rem;
    border-radius: 999px;
    background: #fee2e2;
    color: #b91c1c;
    font-size: 0.75rem;
    font-weight: 700;
}
.cd-link { color: var(--c-accent-dark, #0f766e); font-size: 0.82rem; font-weight: 600; text-decoration: none; }
.cd-link:hover { text-decoration: underline; }

.cd-error { margin: 0; color: #dc2626; font-size: 0.85rem; }
.cd-empty { padding: 1.25rem 0; text-align: center; color: var(--c-muted, #64748b); font-size: 0.88rem; }

.cd-metrics { display: grid; grid-template-columns: repeat(auto-fit, minmax(160px, 1fr)); gap: 0.6rem; }
.cd-metric {
    display: flex;
    flex-direction: column;
    gap: 0.15rem;
    padding: 0.75rem 0.9rem;
    border: 1px solid var(--c-border, #e2e8f0);
    border-radius: 12px;
}
.cd-metric strong { font-size: 1.15rem; font-variant-numeric: tabular-nums; }
.cd-metric-label { font-size: 0.75rem; font-weight: 600; color: var(--c-muted, #64748b); }
.cd-metric-sub { font-size: 0.72rem; color: var(--c-muted, #64748b); }

.cd-table-wrap { overflow-x: auto; margin: 0 -0.25rem; }
.cd-table { width: 100%; min-width: 620px; border-collapse: collapse; font-size: 0.82rem; }
.cd-table th {
    text-align: left;
    font-size: 0.7rem;
    font-weight: 700;
    letter-spacing: 0.04em;
    text-transform: uppercase;
    color: var(--c-muted, #64748b);
    padding: 0.5rem 0.4rem;
    border-bottom: 1px solid var(--c-border, #e2e8f0);
    white-space: nowrap;
}
.cd-table td { padding: 0.55rem 0.4rem; border-bottom: 1px solid var(--c-border, #f1f5f9); }
.cd-table .num { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
.cd-name { font-weight: 600; }
.cd-negative { color: #dc2626; font-weight: 600; }
.cd-positive { color: #15803d; font-weight: 600; }
.cd-footnote { margin: 0; font-size: 0.75rem; color: var(--c-muted, #64748b); }
</style>
