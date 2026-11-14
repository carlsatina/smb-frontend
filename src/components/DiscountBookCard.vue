<template>
    <section class="report-card report-card--wide db">
        <div class="card-header db-header">
            <div>
                <h2>Senior/PWD sales book</h2>
                <p>Every discount given with the holder's name and ID, for BIR records.</p>
            </div>
            <button type="button" class="db-export" :disabled="isExporting || !book?.entries.length" @click="exportCsv">
                <mdicon name="download-outline" size="16" />
                {{ isExporting ? 'Exporting…' : 'Export CSV' }}
            </button>
        </div>

        <div v-if="codeOptions.length" class="db-chips" role="group" aria-label="Discounts to show">
            <button
                v-for="option in codeOptions"
                :key="option.code"
                type="button"
                class="db-chip"
                :class="{ 'is-active': selectedCodes.includes(option.code) }"
                :aria-pressed="selectedCodes.includes(option.code)"
                @click="toggleCode(option.code)"
            >
                {{ option.label }}
            </button>
        </div>

        <p v-if="book && !book.idsRevealed" class="db-note">
            <mdicon name="eye-off-outline" size="14" />
            ID numbers are masked. Owners can grant “See discount holder IDs” in Roles &amp; permissions.
        </p>

        <SkeletonLoader v-if="isLoading" variant="table" :rows="4" label="Loading discount book…" />
        <p v-else-if="error" class="db-error">{{ error }}</p>
        <div v-else-if="!book?.entries.length" class="db-empty">No discounts given in this range.</div>

        <template v-else>
            <div class="db-table-wrap">
                <table class="db-table">
                    <thead>
                        <tr>
                            <th>Date</th>
                            <th>Receipt</th>
                            <th>Holder</th>
                            <th class="num">Gross</th>
                            <th class="num">VAT-exempt</th>
                            <th class="num">VAT removed</th>
                            <th class="num">Discount</th>
                            <th class="num">Net</th>
                        </tr>
                    </thead>
                    <tbody>
                        <tr v-for="entry in book.entries" :key="entry.id">
                            <td class="db-date">{{ formatDateTime(entry.soldAt) }}</td>
                            <td>{{ entry.receiptNumber ? `#${entry.receiptNumber}` : '—' }}</td>
                            <td>
                                <div class="db-holder">
                                    <span class="db-code">{{ entry.code }}</span>
                                    <span>{{ entry.holderName || '—' }}</span>
                                </div>
                                <div class="db-sub">
                                    {{ entry.holderIdNumber || 'No ID' }}
                                    <template v-if="entry.dinerCount"> · {{ entry.holderCount }}/{{ entry.dinerCount }} diners</template>
                                </div>
                            </td>
                            <td class="num">{{ formatMoney(entry.grossSales) }}</td>
                            <td class="num">{{ formatMoney(entry.vatExemptSales) }}</td>
                            <td class="num">{{ formatMoney(entry.vatRemoved) }}</td>
                            <td class="num">{{ formatMoney(entry.discount) }}</td>
                            <td class="num">{{ formatMoney(entry.netSales) }}</td>
                        </tr>
                    </tbody>
                    <tfoot>
                        <tr>
                            <td colspan="3">{{ book.totals.count }} discount{{ book.totals.count === 1 ? '' : 's' }}</td>
                            <td class="num">{{ formatMoney(book.totals.grossSales) }}</td>
                            <td class="num">{{ formatMoney(book.totals.vatExemptSales) }}</td>
                            <td class="num">{{ formatMoney(book.totals.vatRemoved) }}</td>
                            <td class="num">{{ formatMoney(book.totals.discount) }}</td>
                            <td class="num">{{ formatMoney(book.totals.netSales) }}</td>
                        </tr>
                    </tfoot>
                </table>
            </div>
            <p v-if="book.truncated" class="db-note">Showing the first {{ book.entries.length }}. Pick a shorter range to see the rest.</p>
        </template>
    </section>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import SkeletonLoader from '@/components/SkeletonLoader.vue';
import { listDiscountTypes, type DiscountType } from '@/api/discountTypes';
import { exportDiscountBook, getDiscountBook, type DiscountBookResponse } from '@/api/reports';
import { useToast } from '@/composables/useToast';
import { useStoreContextStore } from '@/stores/storeContext';

const props = defineProps<{ from: string; to: string }>();

const storeContext = useStoreContextStore();
const { showToast } = useToast();

const book = ref<DiscountBookResponse | null>(null);
const types = ref<DiscountType[]>([]);
const selectedCodes = ref<string[]>(['SC', 'PWD']);
const isLoading = ref(false);
const isExporting = ref(false);
const error = ref('');
let requestSeq = 0;

// Senior and PWD first (as separate chips), then the store's own discounts (including removed ones).
const codeOptions = computed(() =>
    [...types.value]
        .sort((a, b) => Number(b.statutory) - Number(a.statutory) || a.sortOrder - b.sortOrder)
        .flatMap((type) =>
            type.holderTypes?.length
                ? type.holderTypes.map((option) => ({ code: option.code, label: option.code }))
                : [{ code: type.code, label: type.statutory ? type.code : type.name }]
        )
);

const toggleCode = (code: string) => {
    selectedCodes.value = selectedCodes.value.includes(code)
        ? selectedCodes.value.filter((entry) => entry !== code)
        : [...selectedCodes.value, code];
};

const load = async () => {
    const storeId = storeContext.currentStoreId;
    if (!storeId) return;
    const seq = ++requestSeq;
    isLoading.value = true;
    error.value = '';
    try {
        // No chip selected = every discount.
        const data = await getDiscountBook(storeId, { from: props.from, to: props.to, codes: selectedCodes.value });
        if (seq === requestSeq) book.value = data;
    } catch (err: any) {
        if (seq === requestSeq) error.value = err?.body?.error?.message || 'Unable to load the discount book.';
    } finally {
        if (seq === requestSeq) isLoading.value = false;
    }
};

const loadTypes = async () => {
    const storeId = storeContext.currentStoreId;
    if (!storeId) return;
    try {
        const { discountTypes } = await listDiscountTypes(storeId, { includeArchived: true });
        types.value = discountTypes;
    } catch {
        types.value = [];
    }
};

watch(() => storeContext.currentStoreId, loadTypes, { immediate: true });
watch(() => [storeContext.currentStoreId, props.from, props.to, selectedCodes.value.join(',')], load, { immediate: true });

const exportCsv = async () => {
    const storeId = storeContext.currentStoreId;
    if (!storeId) return;
    isExporting.value = true;
    try {
        const { blob, filename } = await exportDiscountBook(storeId, {
            from: props.from,
            to: props.to,
            codes: selectedCodes.value,
        });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = filename;
        link.click();
        URL.revokeObjectURL(url);
    } catch (err: any) {
        showToast(err?.body?.error?.message || 'Unable to export.', 'error');
    } finally {
        isExporting.value = false;
    }
};

const formatDateTime = (value: string) => {
    const timeZone = book.value?.timeZone || storeContext.currentStore?.timezone || undefined;
    try {
        return new Intl.DateTimeFormat(undefined, {
            timeZone,
            month: 'short',
            day: 'numeric',
            hour: 'numeric',
            minute: '2-digit',
        }).format(new Date(value));
    } catch {
        return value;
    }
};

const formatMoney = (value: number) => {
    const currency = storeContext.currentStore?.currency || 'PHP';
    try {
        return new Intl.NumberFormat(undefined, { style: 'currency', currency }).format(value || 0);
    } catch {
        return value.toFixed(2);
    }
};
</script>

<style scoped>
.db {
    display: flex;
    flex-direction: column;
    gap: 0.85rem;
}

.db-header {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    gap: 0.75rem;
    flex-wrap: wrap;
}

/* Same as the dashboard's card headers (its styles are scoped). */
.db-header h2 {
    font-size: 1rem;
    font-weight: 700;
    color: var(--c-text);
    margin: 0 0 0.2rem;
}

.db-header p {
    margin: 0;
    color: var(--c-muted);
    font-size: 0.82rem;
}

.db-export {
    display: inline-flex;
    align-items: center;
    gap: 0.35rem;
    border: 1px solid var(--c-border, #e2e8f0);
    border-radius: 8px;
    background: #fff;
    padding: 0.45rem 0.85rem;
    font-size: 0.82rem;
    font-weight: 600;
    font-family: inherit;
    color: var(--c-text, #0f172a);
    cursor: pointer;
}

.db-export:disabled {
    opacity: 0.5;
    cursor: not-allowed;
}

.db-chips {
    display: flex;
    flex-wrap: wrap;
    gap: 0.4rem;
}

.db-chip {
    border: 1px solid var(--c-border, #e2e8f0);
    border-radius: 999px;
    background: #fff;
    padding: 0.3rem 0.8rem;
    font-size: 0.78rem;
    font-weight: 600;
    font-family: inherit;
    color: var(--c-muted, #64748b);
    cursor: pointer;
}

.db-chip.is-active {
    border-color: var(--c-accent, #0d9488);
    background: #f0fdfa;
    color: var(--c-accent-dark, #0f766e);
}

.db-note {
    display: flex;
    align-items: center;
    gap: 0.35rem;
    margin: 0;
    font-size: 0.78rem;
    color: var(--c-muted, #64748b);
}

.db-error {
    margin: 0;
    color: #dc2626;
    font-size: 0.85rem;
}

.db-empty {
    padding: 1.25rem 0;
    text-align: center;
    color: var(--c-muted, #64748b);
    font-size: 0.88rem;
}

.db-table-wrap {
    overflow-x: auto;
    margin: 0 -0.25rem;
}

.db-table {
    width: 100%;
    min-width: 760px;
    border-collapse: collapse;
    font-size: 0.82rem;
}

.db-table th {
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

.db-table td {
    padding: 0.55rem 0.4rem;
    border-bottom: 1px solid var(--c-border, #f1f5f9);
    vertical-align: top;
}

.db-table .num {
    text-align: right;
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
}

.db-table tfoot td {
    font-weight: 700;
    border-bottom: none;
    border-top: 1px solid var(--c-border, #e2e8f0);
}

.db-date {
    white-space: nowrap;
    color: var(--c-muted, #64748b);
}

.db-holder {
    display: flex;
    align-items: center;
    gap: 0.4rem;
    font-weight: 600;
}

.db-code {
    padding: 0.05rem 0.4rem;
    border-radius: 999px;
    background: #f0fdfa;
    color: var(--c-accent-dark, #0f766e);
    font-size: 0.68rem;
    font-weight: 700;
}

.db-sub {
    margin-top: 0.1rem;
    font-size: 0.75rem;
    color: var(--c-muted, #64748b);
    font-variant-numeric: tabular-nums;
}
</style>
