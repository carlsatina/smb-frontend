<template>
    <section class="sales-page">
        <PullToRefresh :on-refresh="loadSales" :disabled="isLoading" />

        <CsvImportPreviewModal
            :show="showImportPreview"
            :file="pendingImportFile"
            title="Import Sales"
            :confirming="isImporting"
            @confirm="confirmImport"
            @cancel="cancelImport"
            @update:show="showImportPreview = $event"
        />
        <DeleteSaleModal :sale="deletingSale" @close="deletingSale = null" @deleted="handleSaleDeleted" />
        <DeleteFilteredSalesModal
            :show="showBulkDelete"
            :filters="bulkDeleteFilters"
            :count="total"
            :period-label="exactPeriodLabel"
            :filter-labels="activeFilterLabels"
            @close="showBulkDelete = false"
            @deleted="handleBulkDeleted"
        />
        <EditSaleModal
            :sale-id="editingSaleId"
            :products="productOptions"
            :payment-method-options="paymentMethodOptions"
            @close="editingSaleId = null"
            @saved="handleSaleSaved"
        />
        <div class="sales-shell">

            <!-- HEADER -->
            <button type="button" class="back-link" @click="goToPos">
                <mdicon name="arrow-left" size="15" />
                POS
            </button>
            <header class="sales-header">
                <div class="sales-title">
                    <h1>Sales history</h1>
                    <p>Track finalized tickets, receipts, and cashier performance for {{ currentStoreLabel }}.</p>
                </div>
                <div class="sales-kpis">
                    <template v-if="isLoading">
                        <div v-for="i in 4" :key="i" class="kpi-card kpi-card--skeleton">
                            <span class="skeleton-cell skeleton-cell--kpi-lbl"></span>
                            <span class="skeleton-cell skeleton-cell--kpi-val"></span>
                        </div>
                    </template>
                    <template v-else>
                        <div class="kpi-card">
                            <span class="kpi-label">Transactions</span>
                            <span class="kpi-value">{{ salesCount }}</span>
                            <span class="kpi-sub">This period</span>
                        </div>
                        <div class="kpi-card">
                            <span class="kpi-label">Total sales</span>
                            <span class="kpi-value">{{ formatMoney(totalSales) }}</span>
                        </div>
                        <div class="kpi-card">
                            <span class="kpi-label">Avg ticket</span>
                            <span class="kpi-value">{{ formatMoney(avgTicket) }}</span>
                        </div>
                        <div class="kpi-card" :class="{ 'kpi-card--warn': voidedCount > 0 }">
                            <span class="kpi-label">
                                <span v-if="voidedCount > 0" class="kpi-dot kpi-dot--warn"></span>
                                Voided
                            </span>
                            <span class="kpi-value">{{ voidedCount }}</span>
                        </div>
                    </template>
                </div>
            </header>

            <div class="sales-main">

                    <!-- TOOLBAR -->
                    <div class="filter-bar">
                        <div class="filter-bar__top">
                            <div class="filter-pills" role="tablist" aria-label="Sale status">
                                <button class="pill" :class="{ active: statusFilter === 'ALL' }" @click="statusFilter = 'ALL'">All</button>
                                <button class="pill" :class="{ active: statusFilter === 'FINALIZED' }" @click="statusFilter = 'FINALIZED'">Finalized</button>
                                <button class="pill" :class="{ active: statusFilter === 'VOIDED' }" @click="statusFilter = 'VOIDED'">
                                    <span v-if="voidedCount > 0" class="pill-alert-dot"></span>
                                    Voided
                                </button>
                            </div>
                            <div class="search-box">
                                <mdicon name="magnify" size="17" class="search-box__icon" />
                                <input
                                    v-model="searchQuery"
                                    type="search"
                                    class="search-input"
                                    placeholder="Search receipt, cashier, or item"
                                    aria-label="Search sales on this page by receipt, cashier, or item"
                                />
                                <button
                                    v-if="searchQuery"
                                    type="button"
                                    class="search-box__clear"
                                    aria-label="Clear search"
                                    @click="searchQuery = ''"
                                >
                                    <mdicon name="close" size="15" />
                                </button>
                            </div>
                            <div class="toolbar-actions">
                                <button class="toolbar-button" :disabled="isExporting" title="Export CSV" aria-label="Export CSV" @click="handleExport">
                                    <mdicon name="tray-arrow-down" size="16" />
                                    <span class="toolbar-button__text">{{ isExporting ? 'Exporting…' : 'Export' }}</span>
                                </button>
                                <button v-if="canEdit" class="toolbar-button" :disabled="isImporting" title="Import CSV" aria-label="Import CSV" @click="triggerImport">
                                    <mdicon name="tray-arrow-up" size="16" />
                                    <span class="toolbar-button__text">{{ isImporting ? 'Importing…' : 'Import' }}</span>
                                </button>
                                <button
                                    v-if="isOwner"
                                    class="toolbar-button toolbar-button--danger"
                                    :disabled="!canBulkDelete"
                                    :title="bulkDeleteTitle"
                                    :aria-label="bulkDeleteTitle"
                                    @click="openBulkDelete"
                                >
                                    <mdicon name="delete-sweep-outline" size="16" />
                                    <span class="toolbar-button__text">Delete filtered</span>
                                </button>
                                <input
                                    ref="importFileInput"
                                    type="file"
                                    accept=".csv,text/csv"
                                    style="display:none"
                                    @change="handleImportFileSelected"
                                />
                            </div>
                        </div>

                        <div class="filter-bar__chips">
                            <span class="filter-bar__label">
                                <mdicon name="filter-variant" size="15" />
                                Filters
                            </span>
                            <label class="filter-chip" :class="{ 'filter-chip--active': cashierFilter }">
                                <mdicon name="account-outline" size="15" class="filter-chip__icon" />
                                <select v-model="cashierFilter" :disabled="isFilterOptionsLoading" aria-label="Cashier">
                                    <option value="">All cashiers</option>
                                    <option v-for="member in cashierOptions" :key="member.userId" :value="member.userId">
                                        {{ member.fullName || member.email }}
                                    </option>
                                </select>
                            </label>
                            <label class="filter-chip" :class="{ 'filter-chip--active': paymentMethodFilter }">
                                <mdicon name="credit-card-outline" size="15" class="filter-chip__icon" />
                                <select v-model="paymentMethodFilter" :disabled="isFilterOptionsLoading" aria-label="Payment method">
                                    <option value="">All payment methods</option>
                                    <option v-for="method in paymentMethodOptions" :key="method.value" :value="method.value">
                                        {{ method.label }}
                                    </option>
                                </select>
                            </label>
                            <label v-if="channelOptions.length" class="filter-chip" :class="{ 'filter-chip--active': channelFilter }">
                                <mdicon name="storefront-outline" size="15" class="filter-chip__icon" />
                                <select v-model="channelFilter" :disabled="isFilterOptionsLoading" aria-label="Channel">
                                    <option value="">All channels</option>
                                    <option value="WALK_IN">Walk-in</option>
                                    <option v-for="channel in channelOptions" :key="channel.key" :value="channel.key">
                                        {{ channel.name }}
                                    </option>
                                </select>
                            </label>
                            <label class="filter-chip" :class="{ 'filter-chip--active': productFilter }">
                                <mdicon name="package-variant-closed" size="15" class="filter-chip__icon" />
                                <select v-model="productFilter" :disabled="isFilterOptionsLoading" aria-label="Item">
                                    <option value="">All items</option>
                                    <option v-for="product in productOptions" :key="product.id" :value="product.id">
                                        {{ product.name }}
                                    </option>
                                </select>
                            </label>
                            <button
                                v-if="hasActiveFilters"
                                class="clear-filters-button"
                                type="button"
                                :disabled="isFilterOptionsLoading"
                                @click="clearAllFilters"
                            >
                                Clear all
                            </button>
                            <div class="daily-nav">
                                <button class="daily-nav__arrow" type="button" title="Previous" aria-label="Previous period" @click="goToPrevious">
                                    <mdicon name="chevron-left" size="16" />
                                </button>
                                <button class="daily-nav__date" type="button" @click="showDateModal = true">
                                    <mdicon name="calendar-outline" size="15" />
                                    <span>{{ dateRangeLabel }}</span>
                                </button>
                                <button class="daily-nav__arrow" type="button" :disabled="!canGoNext" title="Next" aria-label="Next period" @click="goToNext">
                                    <mdicon name="chevron-right" size="16" />
                                </button>
                            </div>
                        </div>
                    </div>

                    <!-- IMPORT PROGRESS -->
                    <div v-if="isImporting" class="import-progress">
                        <div class="import-progress__label">Importing… {{ Math.round(importProgress) }}%</div>
                        <div class="import-progress__track">
                            <div class="import-progress__fill" :style="{ width: importProgress + '%' }"></div>
                        </div>
                    </div>

                    <!-- IMPORT RESULT -->
                    <div v-if="importResult" class="import-result" :class="importResult.failed > 0 ? 'import-result--warn' : 'import-result--ok'">
                        <div class="import-result__summary">
                            <span>Import complete: <strong>{{ importResult.imported }}</strong> sale{{ importResult.imported !== 1 ? 's' : '' }} added{{ importResult.failed > 0 ? `, ${importResult.failed} failed` : '' }}.</span>
                            <button class="import-result__close" @click="importResult = null">✕</button>
                        </div>
                        <ul v-if="importResult.errors.length > 0" class="import-result__errors">
                            <li v-for="err in importResult.errors" :key="err.saleId + err.message">
                                <strong>Sale {{ err.saleId }}</strong> — {{ err.message }}
                            </li>
                        </ul>
                    </div>

                    <!-- TABLE PANEL -->
                    <section class="sales-panel">
                        <Teleport to="body">
                            <Transition name="modal">
                                <div v-if="showDateModal" class="date-modal-overlay" @click.self="showDateModal = false">
                                    <div class="date-modal">
                                        <div class="date-modal__header">
                                            <h3>Select Date Range</h3>
                                            <button class="date-modal__close" @click="showDateModal = false">
                                                <mdicon name="close" size="20" />
                                            </button>
                                        </div>
                                        <div class="date-modal__options">
                                            <button class="date-modal__option" :class="{ active: dateMode === 'today' }" @click="selectDateMode('today')">
                                                <mdicon name="calendar-today" size="20" />
                                                <span>Today</span>
                                            </button>
                                            <button class="date-modal__option" :class="{ active: dateMode === 'weekly' }" @click="selectDateMode('weekly')">
                                                <mdicon name="calendar-week" size="20" />
                                                <span>This Week</span>
                                            </button>
                                            <button class="date-modal__option" :class="{ active: dateMode === 'monthly' }" @click="selectDateMode('monthly')">
                                                <mdicon name="calendar-month" size="20" />
                                                <span>This Month</span>
                                            </button>
                                            <button class="date-modal__option" :class="{ active: dateMode === 'custom' }" @click="dateMode = 'custom'">
                                                <mdicon name="calendar-range" size="20" />
                                                <span>Custom Range</span>
                                            </button>
                                        </div>
                                        <div v-if="dateMode === 'custom'" class="date-modal__custom">
                                            <label class="date-modal__field">
                                                <span>From</span>
                                                <input v-model="customFromDate" type="date" />
                                            </label>
                                            <label class="date-modal__field">
                                                <span>To</span>
                                                <input v-model="customToDate" type="date" />
                                            </label>
                                            <button class="date-modal__apply" @click="applyCustomRange">Apply Range</button>
                                        </div>
                                    </div>
                                </div>
                            </Transition>
                        </Teleport>

                        <div v-if="!storeContext.currentStoreId" class="panel-state">
                            Select or create a store to view sales history.
                        </div>
                        <SkeletonLoader v-else-if="isLoading" :rows="8" label="Loading sales…" />
                        <div v-else class="table-wrap">
                            <table class="sales-table">
                                <thead>
                                    <tr>
                                        <th>Receipt</th>
                                        <th>Cashier</th>
                                        <th>Payment</th>
                                        <th class="items-col">Items</th>
                                        <th class="align-right">Total</th>
                                        <th>Status</th>
                                        <th class="align-right">Actions</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    <tr
                                        v-for="sale in filteredSales"
                                        :key="sale.id"
                                        class="sales-row"
                                        :class="{ 'row-voided': sale.status === 'VOIDED' }"
                                    >
                                        <td>
                                            <div class="receipt-number">{{ sale.receiptNumber ? `#${sale.receiptNumber}` : '—' }}</div>
                                            <div class="sale-meta">{{ formatDate(sale.createdAt) }}</div>
                                            <div
                                                v-if="sale.editedAt"
                                                class="sale-edited"
                                                :title="`Edited ${formatDate(sale.editedAt)}`"
                                            >
                                                <mdicon name="pencil" size="12" /> Edited
                                            </div>
                                        </td>
                                        <td class="sale-meta">{{ sale.cashier?.fullName || sale.cashier?.email || '—' }}</td>
                                        <td class="sale-payment">
                                            {{ formatPaymentMethod(sale.paymentMethod) }}
                                            <span v-if="sale.channel" class="channel-tag">{{ channelName(sale.channel) }}</span>
                                        </td>
                                        <td class="items-col">
                                            <div class="item-list">
                                                <div v-for="item in sale.items" :key="item.id" class="item-line">
                                                    <span class="item-qty">{{ item.qty }}×</span>
                                                    <span class="item-name">{{ item.name }}</span>
                                                    <span
                                                        v-if="item.discountRef && discountCode(sale, item.discountRef)"
                                                        class="item-discount-tag"
                                                    >{{ discountCode(sale, item.discountRef) }}</span>
                                                </div>
                                            </div>
                                            <div v-if="saleDiscountLines(sale).length" class="discount-lines">
                                                <div
                                                    v-for="line in saleDiscountLines(sale)"
                                                    :key="line.key"
                                                    class="discount-line"
                                                    :title="line.title"
                                                >
                                                    <mdicon name="tag-outline" size="12" />
                                                    <span class="discount-line__label">{{ line.label }}</span>
                                                    <span class="discount-line__amount">−{{ formatMoney(line.amount) }}</span>
                                                </div>
                                            </div>
                                        </td>
                                        <td class="sale-total">
                                            {{ formatMoney(sale.total) }}
                                            <div v-if="sale.discount > 0" class="sale-total__was">
                                                <s>{{ formatMoney(sale.subtotal) }}</s>
                                            </div>
                                        </td>
                                        <td>
                                            <span class="status-pill" :class="statusClass(sale.status)">
                                                {{ formatStatus(sale.status) }}
                                            </span>
                                        </td>
                                        <td class="actions-cell">
                                            <div class="row-actions">
                                                <button
                                                    type="button"
                                                    class="table-action-button"
                                                    :disabled="printingSaleId === sale.id"
                                                    @click="printSale(sale.id)"
                                                >
                                                    {{ printingSaleId === sale.id ? 'Printing...' : 'Print' }}
                                                </button>
                                                <button
                                                    v-if="sale.status === 'FINALIZED' && canEdit"
                                                    type="button"
                                                    class="table-action-button"
                                                    :disabled="voidingSaleId === sale.id"
                                                    @click="editingSaleId = sale.id"
                                                >
                                                    Edit
                                                </button>
                                                <button
                                                    v-if="sale.status === 'FINALIZED' && canVoid"
                                                    type="button"
                                                    class="table-action-button table-action-button--danger"
                                                    :disabled="voidingSaleId === sale.id"
                                                    @click="voidSaleRow(sale.id)"
                                                >
                                                    {{ voidingSaleId === sale.id ? 'Voiding...' : 'Void' }}
                                                </button>
                                                <button
                                                    v-if="isOwner"
                                                    type="button"
                                                    class="table-action-button table-action-button--icon"
                                                    :disabled="voidingSaleId === sale.id"
                                                    :title="`Delete ${sale.receiptNumber ? `receipt #${sale.receiptNumber}` : 'sale'}`"
                                                    :aria-label="`Delete ${sale.receiptNumber ? `receipt #${sale.receiptNumber}` : 'sale'}`"
                                                    @click="deletingSale = sale"
                                                >
                                                    <mdicon name="trash-can-outline" size="16" />
                                                </button>
                                            </div>
                                        </td>
                                    </tr>
                                    <tr v-if="filteredSales.length === 0">
                                        <td colspan="7" class="empty-state">No sales match your filters.</td>
                                    </tr>
                                </tbody>
                            </table>
                        </div>

                        <div class="pagination" v-if="totalPages > 0">
                            <div class="pagination-info">
                                <span>{{ cashierLimit ? `Latest ${cashierLimit} sales` : `${total} sale${total !== 1 ? 's' : ''}` }}</span>
                                <label class="pagination-size" v-if="!cashierLimit">
                                    <span>Show</span>
                                    <select v-model.number="pageSizeRef">
                                        <option v-for="size in pageSizeOptions" :key="size" :value="size">{{ size }}</option>
                                    </select>
                                </label>
                            </div>
                            <div v-if="totalPages > 1 && !cashierLimit" class="pagination-controls">
                                <button class="page-btn" :disabled="page === 1" @click="changePage(page - 1)">
                                    <mdicon name="chevron-left" size="18" />
                                </button>
                                <span class="page-indicator">{{ page }} / {{ totalPages }}</span>
                                <button class="page-btn" :disabled="page === totalPages" @click="changePage(page + 1)">
                                    <mdicon name="chevron-right" size="18" />
                                </button>
                            </div>
                        </div>
                    </section>
            </div>
        </div>
    </section>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import PullToRefresh from '@/components/PullToRefresh.vue';
import { useRoute, useRouter } from 'vue-router';
import SkeletonLoader from '@/components/SkeletonLoader.vue';
import CsvImportPreviewModal from '@/components/CsvImportPreviewModal.vue';
import EditSaleModal from '@/components/EditSaleModal.vue';
import DeleteSaleModal from '@/components/DeleteSaleModal.vue';
import DeleteFilteredSalesModal from '@/components/DeleteFilteredSalesModal.vue';
import { listProducts, ProductResponse } from '@/api/products';
import { exportSales, getSale, importSales, listSales, SaleDetail, SaleListFilters, SalesImportResult, SaleSummary, voidSale } from '@/api/sales';
import { listStoreMembers, StoreMember } from '@/api/storeMembers';
import { useToast } from '@/composables/useToast';
import { useStoreContextStore } from '@/stores/storeContext';
import { canAccess } from '@/utils/roleAccess';
import { zonedDayStartIso, zonedDayEndIso } from '@/utils/datetime';

const router = useRouter();
const route = useRoute();
const storeContext = useStoreContextStore();
const { showToast } = useToast();
const isExporting = ref(false);
const isImporting = ref(false);
const importProgress = ref(0);
const importFileInput = ref<HTMLInputElement | null>(null);
const pendingImportFile = ref<File | null>(null);
const showImportPreview = ref(false);
const importResult = ref<SalesImportResult | null>(null);
let progressTimer: ReturnType<typeof setInterval> | null = null;

const startImportProgress = () => {
    importProgress.value = 0;
    isImporting.value = true;
    progressTimer = setInterval(() => {
        if (importProgress.value < 85) {
            const remaining = 85 - importProgress.value;
            importProgress.value = Math.min(85, importProgress.value + Math.max(0.8, remaining * 0.06));
        }
    }, 120);
};

const finishImportProgress = () =>
    new Promise<void>((resolve) => {
        if (progressTimer) { clearInterval(progressTimer); progressTimer = null; }
        importProgress.value = 100;
        setTimeout(() => {
            isImporting.value = false;
            importProgress.value = 0;
            resolve();
        }, 500);
    });

const sales = ref<SaleSummary[]>([]);
const isLoading = ref(true);
const isFilterOptionsLoading = ref(false);
const isResettingFilters = ref(false);
const printingSaleId = ref<string | null>(null);
const voidingSaleId = ref<string | null>(null);
const editingSaleId = ref<string | null>(null);
// Deleting sales is owner-only (server enforces the same).
const deletingSale = ref<SaleSummary | null>(null);
const isOwner = computed(() => storeContext.currentStore?.role === 'OWNER');
const showBulkDelete = ref(false);
// Filters snapshotted when the dialog opens, so the delete matches the list
// the owner was looking at.
const bulkDeleteFilters = ref<SaleListFilters>({});

const searchQuery = ref('');
const showDateModal = ref(false);
const dateMode = ref<'today' | 'weekly' | 'monthly' | 'custom'>('today');
const fromDate = ref(formatDateInput(new Date()));
const toDate = ref(formatDateInput(new Date()));
const customFromDate = ref(formatDateInput(new Date()));
const customToDate = ref(formatDateInput(new Date()));
const page = ref(1);
const cashierLimit = computed(() => {
    const role = storeContext.currentStore?.role;
    const limit = storeContext.currentStore?.cashierSalesHistoryLimit;
    return role === 'CASHIER' && limit ? limit : null;
});
const pageSize = computed({
    get: () => cashierLimit.value ?? pageSizeRef.value,
    set: (v: number) => { pageSizeRef.value = v; },
});
const pageSizeRef = ref(20);
const pageSizeOptions = [10, 20, 50];
const total = ref(0);
const cashierFilter = ref('');
const paymentMethodFilter = ref('');
const productFilter = ref('');
const channelFilter = ref('');
// Includes channels turned off since, so older Grab sales still filter and label correctly.
const channelOptions = computed(() => storeContext.currentStore?.salesChannels ?? []);
const channelName = (key: string) => channelOptions.value.find((channel) => channel.key === key)?.name ?? key;
const cashierOptions = ref<StoreMember[]>([]);
const productOptions = ref<ProductResponse[]>([]);
const ALL_PAYMENT_METHOD_OPTIONS = [
    { value: 'CASH', label: 'Cash' },
    { value: 'CARD', label: 'Card' },
    { value: 'GCASH', label: 'GCash' },
    { value: 'MAYA', label: 'Maya' },
    { value: 'TRANSFER', label: 'Bank transfer' },
    { value: 'OTHER', label: 'Other' },
];
const paymentMethodOptions = computed(() => {
    const configured = storeContext.currentStore?.paymentMethods;
    if (!configured?.length) return ALL_PAYMENT_METHOD_OPTIONS;
    return ALL_PAYMENT_METHOD_OPTIONS.filter(o => configured.includes(o.value));
});

function formatDateInput(date: Date): string {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
}

const dateRangeLabel = computed(() => {
    const today = formatDateInput(new Date());
    const from = fromDate.value;
    const to = toDate.value;

    // Check if it's a full month (monthly mode)
    if (dateMode.value === 'monthly') {
        const [year, month] = from.split('-').map(Number);
        return new Date(year, month - 1, 1).toLocaleDateString(undefined, {
            month: 'long',
            year: 'numeric',
        });
    }

    if (from === to) {
        if (from === today) return 'Today';
        const yesterday = new Date();
        yesterday.setDate(yesterday.getDate() - 1);
        if (from === formatDateInput(yesterday)) return 'Yesterday';
        const [year, month, day] = from.split('-').map(Number);
        return new Date(year, month - 1, day).toLocaleDateString(undefined, {
            weekday: 'short',
            month: 'short',
            day: 'numeric',
        });
    }

    const formatShort = (dateStr: string) => {
        const [year, month, day] = dateStr.split('-').map(Number);
        return new Date(year, month - 1, day).toLocaleDateString(undefined, {
            month: 'short',
            day: 'numeric',
        });
    };

    return `${formatShort(from)} – ${formatShort(to)}`;
});

const canGoNext = computed(() => {
    const today = new Date();
    if (dateMode.value === 'monthly') {
        // Can't go next if we're in the current month
        const [year, month] = fromDate.value.split('-').map(Number);
        return year < today.getFullYear() || (year === today.getFullYear() && month - 1 < today.getMonth());
    }
    return toDate.value < formatDateInput(today);
});

const selectDateMode = (mode: 'today' | 'weekly' | 'monthly') => {
    dateMode.value = mode;
    const today = new Date();

    if (mode === 'today') {
        fromDate.value = formatDateInput(today);
        toDate.value = formatDateInput(today);
    } else if (mode === 'weekly') {
        const dayOfWeek = today.getDay();
        const startOfWeek = new Date(today);
        startOfWeek.setDate(today.getDate() - dayOfWeek);
        fromDate.value = formatDateInput(startOfWeek);
        toDate.value = formatDateInput(today);
    } else if (mode === 'monthly') {
        const startOfMonth = new Date(today.getFullYear(), today.getMonth(), 1);
        const endOfMonth = new Date(today.getFullYear(), today.getMonth() + 1, 0);
        fromDate.value = formatDateInput(startOfMonth);
        toDate.value = formatDateInput(endOfMonth);
    }

    showDateModal.value = false;
    page.value = 1;
    loadSales();
};

const applyCustomRange = () => {
    if (customFromDate.value > customToDate.value) {
        const temp = customFromDate.value;
        customFromDate.value = customToDate.value;
        customToDate.value = temp;
    }
    fromDate.value = customFromDate.value;
    toDate.value = customToDate.value;
    showDateModal.value = false;
    page.value = 1;
    loadSales();
};

const goToPrevious = () => {
    if (dateMode.value === 'monthly') {
        // Navigate to previous month
        const [year, month] = fromDate.value.split('-').map(Number);
        const prevMonth = new Date(year, month - 2, 1); // month - 2 because month is 1-indexed
        const endOfPrevMonth = new Date(year, month - 1, 0);
        fromDate.value = formatDateInput(prevMonth);
        toDate.value = formatDateInput(endOfPrevMonth);
    } else {
        const from = new Date(fromDate.value + 'T00:00:00');
        const to = new Date(toDate.value + 'T00:00:00');
        const diff = Math.round((to.getTime() - from.getTime()) / (1000 * 60 * 60 * 24));

        from.setDate(from.getDate() - diff - 1);
        to.setDate(to.getDate() - diff - 1);

        fromDate.value = formatDateInput(from);
        toDate.value = formatDateInput(to);
        dateMode.value = 'custom';
    }
    page.value = 1;
    loadSales();
};

const goToNext = () => {
    if (!canGoNext.value) return;

    if (dateMode.value === 'monthly') {
        // Navigate to next month
        const [year, month] = fromDate.value.split('-').map(Number);
        const nextMonth = new Date(year, month, 1); // month is already correct for next month
        const endOfNextMonth = new Date(year, month + 1, 0);
        const today = new Date();

        // Don't go beyond current month
        if (nextMonth > today) return;

        fromDate.value = formatDateInput(nextMonth);
        toDate.value = formatDateInput(endOfNextMonth);
    } else {
        const from = new Date(fromDate.value + 'T00:00:00');
        const to = new Date(toDate.value + 'T00:00:00');
        const today = new Date();
        const diff = Math.round((to.getTime() - from.getTime()) / (1000 * 60 * 60 * 24));

        from.setDate(from.getDate() + diff + 1);
        to.setDate(to.getDate() + diff + 1);

        if (to > today) {
            to.setTime(today.getTime());
        }

        fromDate.value = formatDateInput(from);
        toDate.value = formatDateInput(to);
        dateMode.value = 'custom';
    }
    page.value = 1;
    loadSales();
};

const statusFilter = ref<'ALL' | 'FINALIZED' | 'VOIDED'>('ALL');
const canVoid = computed(() => canAccess(storeContext.currentStore, 'salesVoid'));
const canEdit = computed(() => canAccess(storeContext.currentStore, 'salesEdit'));
const hasAdvancedFilters = computed(() =>
    Boolean(cashierFilter.value || paymentMethodFilter.value || productFilter.value || channelFilter.value)
);

const loadFilterOptions = async () => {
    const storeId = storeContext.currentStoreId;
    if (!storeId) {
        cashierOptions.value = [];
        productOptions.value = [];
        return;
    }

    isFilterOptionsLoading.value = true;
    try {
        const [memberData, productData] = await Promise.all([
            listStoreMembers(storeId),
            listProducts(storeId),
        ]);
        cashierOptions.value = memberData.members
            .slice()
            .sort((a, b) => (a.fullName || a.email).localeCompare(b.fullName || b.email));
        productOptions.value = productData.products
            .slice()
            .sort((a, b) => a.name.localeCompare(b.name));
    } catch (error: any) {
        cashierOptions.value = [];
        productOptions.value = [];
        const message = error?.body?.error?.message || 'Unable to load sales filters.';
        showToast(message, 'error');
    } finally {
        isFilterOptionsLoading.value = false;
    }
};

// The server-side filters behind the list (everything except the on-page search).
const currentListFilters = (): SaleListFilters => {
    const timeZone = storeContext.currentStore?.timezone || 'Asia/Manila';
    return {
        status: statusFilter.value === 'ALL' ? undefined : statusFilter.value,
        from: zonedDayStartIso(fromDate.value, timeZone),
        to: zonedDayEndIso(toDate.value, timeZone),
        cashierId: cashierFilter.value || undefined,
        paymentMethod: paymentMethodFilter.value || undefined,
        productId: productFilter.value || undefined,
        channel: channelFilter.value || undefined,
    };
};

const loadSales = async () => {
    const storeId = storeContext.currentStoreId;
    if (!storeId) {
        sales.value = [];
        total.value = 0;
        isLoading.value = false;
        return;
    }

    isLoading.value = true;
    try {
        const data = await listSales(storeId, {
            ...currentListFilters(),
            page: page.value,
            pageSize: pageSize.value,
        });
        sales.value = data.sales;
        total.value = data.total;
    } finally {
        isLoading.value = false;
    }
};

const clearAdvancedFilters = () => {
    cashierFilter.value = '';
    paymentMethodFilter.value = '';
    productFilter.value = '';
    channelFilter.value = '';
};

const hasActiveFilters = computed(() => hasAdvancedFilters.value || Boolean(searchQuery.value.trim()));

const clearAllFilters = () => {
    clearAdvancedFilters();
    searchQuery.value = '';
};

const resetAdvancedFilters = () => {
    isResettingFilters.value = true;
    clearAdvancedFilters();
    isResettingFilters.value = false;
};

const escapeHtml = (value: string) =>
    value
        .replaceAll('&', '&amp;')
        .replaceAll('<', '&lt;')
        .replaceAll('>', '&gt;')
        .replaceAll('"', '&quot;')
        .replaceAll("'", '&#39;');

// Who got which discount on a listed sale. Amounts include the VAT removed
// (what the customer saved); older sales only have a total discount.
const saleDiscountLines = (sale: SaleSummary) => {
    const discounts = sale.discounts ?? [];
    if (!discounts.length) {
        return sale.discount > 0 ? [{ key: 'manual', label: 'Discount', amount: sale.discount, title: 'Discount' }] : [];
    }
    return discounts.map((entry) => {
        const who = entry.holderName || (entry.scope === 'SALE' ? 'whole order' : entry.name);
        const share = entry.scope === 'SALE' && entry.dinerCount ? ` (${entry.holderCount}/${entry.dinerCount} diners)` : '';
        const saved = entry.amount + entry.vatRemoved;
        return {
            key: entry.id,
            label: `${entry.code} · ${who}${share}`,
            amount: saved,
            title:
                entry.vatRemoved > 0
                    ? `${entry.name}: ${formatMoney(entry.amount)} off + ${formatMoney(entry.vatRemoved)} VAT removed`
                    : `${entry.name}: ${formatMoney(entry.amount)} off`,
        };
    });
};

const discountCode = (sale: SaleSummary, ref: string) => sale.discounts?.find((entry) => entry.id === ref)?.code ?? '';

const buildReceiptMarkup = (sale: SaleDetail) => {
    const receiptNumber = sale.receiptNumber ? `#${sale.receiptNumber}` : '—';
    const cashier = sale.cashier?.fullName || sale.cashier?.email || '—';
    const discountsByRef = new Map((sale.discounts ?? []).map((entry) => [entry.ref, entry]));
    const itemRows = sale.items
        .map(
            (item) => `
                <tr>
                    <td>${escapeHtml(item.name)}${
                        item.discountRef && discountsByRef.get(item.discountRef)
                            ? `<div class="item-note">${escapeHtml(discountsByRef.get(item.discountRef)!.code)} · less ${formatMoney(item.discount)}</div>`
                            : ''
                    }</td>
                    <td>${item.qty}x</td>
                    <td>${formatMoney(item.unitPrice)}</td>
                    <td style="text-align:right;">${formatMoney(item.total)}</td>
                </tr>
            `
        )
        .join('');
    // Configured discounts (Senior/PWD…) list each holder; older sales show one total.
    const configured = sale.discounts ?? [];
    const discountRow = configured.length
        ? configured
              .map((entry) => {
                  const share = entry.scope === 'SALE' && entry.dinerCount ? ` (${entry.holderCount}/${entry.dinerCount} diners)` : '';
                  const holder = [entry.holderName, entry.holderIdNumber ? `ID ${entry.holderIdNumber}` : '']
                      .filter(Boolean)
                      .join(' · ');
                  return `<div class="summary-row"><span>${escapeHtml(entry.name)} discount${escapeHtml(share)}</span><span>-${formatMoney(entry.amount)}</span></div>${
                      holder ? `<div class="summary-note">${escapeHtml(holder)}</div>` : ''
                  }${entry.holderName ? '<div class="signature">Signature</div>' : ''}`;
              })
              .join('') +
          ((sale.vatRemoved ?? 0) > 0
              ? `<div class="summary-row"><span>Less VAT (exempt)</span><span>-${formatMoney(sale.vatRemoved ?? 0)}</span></div>`
              : '')
        : sale.discount > 0
          ? `<div class="summary-row"><span>Discount</span><span>-${formatMoney(sale.discount)}</span></div>`
          : '';
    const exemptRow =
        (sale.vatExemptSales ?? 0) > 0
            ? `<div class="summary-row"><span>VAT-exempt sales</span><span>${formatMoney(sale.vatExemptSales ?? 0)}</span></div>`
            : '';
    const taxRow =
        sale.tax > 0
            ? `<div class="summary-row"><span>VAT (included)</span><span>${formatMoney(sale.tax)}</span></div>`
            : '';

    return `<!doctype html>
<html>
<head>
    <meta charset="utf-8" />
    <title>Receipt ${escapeHtml(receiptNumber)}</title>
    <style>
        body { font-family: Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; color: #0f172a; margin: 24px; }
        .receipt { max-width: 420px; margin: 0 auto; }
        .head { margin-bottom: 20px; border-bottom: 1px solid #e2e8f0; padding-bottom: 12px; }
        .title { font-size: 24px; font-weight: 800; margin: 0 0 4px; }
        .meta { color: #64748b; font-size: 13px; margin: 2px 0; }
        table { width: 100%; border-collapse: collapse; margin: 16px 0; }
        th, td { padding: 8px 0; border-bottom: 1px solid #e2e8f0; font-size: 14px; text-align: left; vertical-align: top; }
        th { color: #64748b; font-size: 12px; text-transform: uppercase; letter-spacing: 0.08em; }
        .summary { margin-top: 20px; border-top: 1px solid #e2e8f0; padding-top: 12px; }
        .summary-row { display: flex; justify-content: space-between; margin: 8px 0; font-size: 14px; }
        .summary-row.total { font-size: 18px; font-weight: 800; color: #0f172a; margin-top: 12px; }
        .item-note, .summary-note { color: #64748b; font-size: 12px; margin-top: 2px; }
        .summary-note { margin: -4px 0 8px; }
        .signature { margin: 18px 0 10px; border-top: 1px solid #94a3b8; width: 60%; padding-top: 2px; color: #94a3b8; font-size: 11px; }
        @media print { body { margin: 0; } .receipt { max-width: none; } }
    </style>
</head>
<body>
    <div class="receipt">
        <div class="head">
            <h1 class="title">${escapeHtml(receiptNumber)}</h1>
            <div class="meta">${escapeHtml(formatDate(sale.createdAt))}</div>
            <div class="meta">${escapeHtml(formatPaymentMethod(sale.paymentMethod))}${sale.channel ? ` · ${escapeHtml(channelName(sale.channel))}` : ''}</div>
            <div class="meta">${escapeHtml(cashier)}</div>
            <div class="meta">${escapeHtml(formatStatus(sale.status))}</div>
        </div>
        <table>
            <thead>
                <tr>
                    <th>Item</th>
                    <th>Qty</th>
                    <th>Unit</th>
                    <th style="text-align:right;">Total</th>
                </tr>
            </thead>
            <tbody>${itemRows}</tbody>
        </table>
        <div class="summary">
            <div class="summary-row"><span>Subtotal</span><span>${formatMoney(sale.subtotal)}</span></div>
            ${discountRow}
            ${taxRow}
            ${exemptRow}
            <div class="summary-row total"><span>Total</span><span>${formatMoney(sale.total)}</span></div>
        </div>
    </div>
</body>
</html>`;
};

const printSale = async (saleId: string) => {
    const storeId = storeContext.currentStoreId;
    if (!storeId) return;

    printingSaleId.value = saleId;
    try {
        const data = await getSale(storeId, saleId);
        const printWindow = window.open('', '_blank', 'width=520,height=720');
        if (!printWindow) {
            showToast('Unable to open print window. Check your popup blocker.', 'error');
            return;
        }
        printWindow.document.open();
        printWindow.document.write(buildReceiptMarkup(data.sale));
        printWindow.document.close();
        printWindow.focus();
        printWindow.print();
    } catch (error: any) {
        const message = error?.body?.error?.message || 'Unable to load sale for printing.';
        showToast(message, 'error');
    } finally {
        if (printingSaleId.value === saleId) {
            printingSaleId.value = null;
        }
    }
};

const voidSaleRow = async (saleId: string) => {
    const storeId = storeContext.currentStoreId;
    if (!storeId) return;
    const confirmed = window.confirm('Void this sale? This will return stock to inventory.');
    if (!confirmed) return;

    voidingSaleId.value = saleId;
    try {
        await voidSale(storeId, saleId);
        await loadSales();
        showToast('Sale voided and inventory updated.', 'success');
    } catch (error: any) {
        const message = error?.body?.error?.message || 'Unable to void sale.';
        showToast(message, 'error');
    } finally {
        if (voidingSaleId.value === saleId) {
            voidingSaleId.value = null;
        }
    }
};

const handleSaleSaved = async (sale: SaleDetail) => {
    editingSaleId.value = null;
    const label = sale.receiptNumber ? `Receipt #${sale.receiptNumber}` : 'Sale';
    showToast(`${label} updated.`, 'success');
    await loadSales();
};

const handleSaleDeleted = async () => {
    deletingSale.value = null;
    // Step back a page if this removed the last row on it.
    if (sales.value.length === 1 && page.value > 1) page.value -= 1;
    await loadSales();
};

// Search only narrows the rows already loaded, so it can't define what a
// bulk delete removes; the owner has to clear it first.
const isSearching = computed(() => Boolean(searchQuery.value.trim()));
const canBulkDelete = computed(() => !isLoading.value && !isSearching.value && total.value > 0);
const bulkDeleteTitle = computed(() => {
    if (isSearching.value) return 'Clear the search to delete by filters';
    if (total.value === 0) return 'No sales match these filters';
    return `Delete the ${total.value} sale${total.value === 1 ? '' : 's'} matching these filters`;
});

const formatDay = (value: string, withYear: boolean) => {
    const [year, month, day] = value.split('-').map(Number);
    return new Date(year, month - 1, day).toLocaleDateString(undefined, {
        month: 'short',
        day: 'numeric',
        ...(withYear ? { year: 'numeric' } : {}),
    });
};

// Always spelled out ("Nov 1 – Nov 12, 2026"), never "Today", so the owner
// knows exactly which days a bulk delete covers.
const exactPeriodLabel = computed(() => {
    const from = fromDate.value;
    const to = toDate.value;
    if (from === to) return formatDay(from, true);
    const sameYear = from.slice(0, 4) === to.slice(0, 4);
    return `${formatDay(from, !sameYear)} – ${formatDay(to, true)}`;
});

const activeFilterLabels = computed(() => {
    const labels: { name: string; value: string }[] = [];
    if (statusFilter.value === 'FINALIZED') labels.push({ name: 'Status', value: 'Finalized only' });
    if (statusFilter.value === 'VOIDED') labels.push({ name: 'Status', value: 'Voided only' });
    if (cashierFilter.value) {
        const member = cashierOptions.value.find((m) => m.userId === cashierFilter.value);
        labels.push({ name: 'Cashier', value: member?.fullName || member?.email || 'Selected cashier' });
    }
    if (paymentMethodFilter.value) {
        const method = paymentMethodOptions.value.find((m) => m.value === paymentMethodFilter.value);
        labels.push({ name: 'Payment', value: method?.label || paymentMethodFilter.value });
    }
    if (channelFilter.value) {
        labels.push({
            name: 'Channel',
            value: channelFilter.value === 'WALK_IN' ? 'Walk-in' : channelName(channelFilter.value),
        });
    }
    if (productFilter.value) {
        const product = productOptions.value.find((p) => p.id === productFilter.value);
        labels.push({ name: 'Item', value: product?.name || 'Selected item' });
    }
    return labels;
});

const openBulkDelete = () => {
    if (!canBulkDelete.value) return;
    bulkDeleteFilters.value = currentListFilters();
    showBulkDelete.value = true;
};

const handleBulkDeleted = async () => {
    showBulkDelete.value = false;
    page.value = 1;
    await loadSales();
};

const changePage = async (nextPage: number) => {
    page.value = nextPage;
    await loadSales();
};

const filteredSales = computed(() => {
    const query = searchQuery.value.trim().toLowerCase();
    return sales.value.filter((sale) => {
        if (query) {
            const receipt = sale.receiptNumber ? String(sale.receiptNumber) : '';
            const cashier = sale.cashier?.fullName || sale.cashier?.email || '';
            const matchesItem = sale.items.some((item) => item.name?.toLowerCase().includes(query));
            if (!receipt.includes(query) && !cashier.toLowerCase().includes(query) && !matchesItem) return false;
        }
        return true;
    });
});

const totalSales = computed(() => sales.value.reduce((sum, sale) => sum + sale.total, 0));
const salesCount = computed(() => sales.value.length);
const avgTicket = computed(() => (sales.value.length ? totalSales.value / sales.value.length : 0));
const voidedCount = computed(() => sales.value.filter((sale) => sale.status === 'VOIDED').length);

const totalPages = computed(() => Math.ceil(total.value / pageSize.value));

const currentStoreLabel = computed(() => {
    const store = storeContext.currentStore;
    if (!store) return 'your store';
    return `${store.name} · ${store.currency}`;
});

const formatMoney = (value: number) => {
    const currency = storeContext.currentStore?.currency || 'USD';
    try {
        return new Intl.NumberFormat(undefined, { style: 'currency', currency }).format(value || 0);
    } catch (error) {
        return new Intl.NumberFormat(undefined, { style: 'currency', currency: 'USD' }).format(value || 0);
    }
};

const formatDate = (value: string) => {
    const date = new Date(value);
    return date.toLocaleString(undefined, {
        timeZone: storeContext.currentStore?.timezone || 'Asia/Manila',
    });
};

const formatStatus = (status: string) => {
    if (status === 'FINALIZED') return 'Finalized';
    if (status === 'VOIDED') return 'Voided';
    if (status === 'PENDING') return 'Pending';
    return status.charAt(0) + status.slice(1).toLowerCase();
};

const formatPaymentMethod = (method: string) => {
    const labels: Record<string, string> = {
        CASH: 'Cash',
        CARD: 'Card',
        GCASH: 'GCash',
        MAYA: 'Maya',
        TRANSFER: 'Bank transfer',
        OTHER: 'Other',
    };
    return labels[method] ?? (method || '—');
};

const statusClass = (status: string) => {
    if (status === 'VOIDED') return 'status-pill--inactive';
    if (status === 'FINALIZED') return 'status-pill--active';
    return 'status-pill--pending';
};

const goToPos = () => {
    if (!storeContext.currentStoreId) return;
    router.push(`/stores/${storeContext.currentStoreId}/pos`);
};

const triggerImport = () => {
    importResult.value = null;
    importFileInput.value?.click();
};

const handleImportFileSelected = (event: Event) => {
    const file = (event.target as HTMLInputElement).files?.[0];
    if (!file || !storeContext.currentStoreId) return;
    (event.target as HTMLInputElement).value = '';
    importResult.value = null;
    pendingImportFile.value = file;
    showImportPreview.value = true;
};

const cancelImport = () => {
    showImportPreview.value = false;
    pendingImportFile.value = null;
};

const confirmImport = async () => {
    const file = pendingImportFile.value;
    if (!file || !storeContext.currentStoreId) return;
    // Close the preview so the import progress is visible on the page.
    showImportPreview.value = false;
    startImportProgress();
    try {
        const result = await importSales(storeContext.currentStoreId, file);
        await finishImportProgress();
        importResult.value = result;
        if (result.imported > 0) await loadSales();
    } catch {
        await finishImportProgress();
        importResult.value = { imported: 0, failed: 1, errors: [{ saleId: '—', message: 'Upload failed. Check the file and try again.' }] };
    } finally {
        pendingImportFile.value = null;
    }
};

const handleExport = async () => {
    const storeId = storeContext.currentStoreId;
    if (!storeId) return;
    isExporting.value = true;
    try {
        const params: Record<string, string> = {};
        if (statusFilter.value && statusFilter.value !== 'ALL') params.status = statusFilter.value;
        if (fromDate.value) params.from = new Date(fromDate.value).toISOString();
        if (toDate.value) {
            const end = new Date(toDate.value);
            end.setHours(23, 59, 59, 999);
            params.to = end.toISOString();
        }
        if (cashierFilter.value) params.cashierId = cashierFilter.value;
        if (paymentMethodFilter.value) params.paymentMethod = paymentMethodFilter.value;
        if (productFilter.value) params.productId = productFilter.value;
        if (channelFilter.value) params.channel = channelFilter.value;

        const { blob, filename } = await exportSales(storeId, params);
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        a.click();
        URL.revokeObjectURL(url);
    } finally {
        isExporting.value = false;
    }
};

onMounted(async () => {
    try {
        await storeContext.fetchStores();
        const routeStoreId = route.params.storeId as string | undefined;
        let storeChangedFromRoute = false;
        if (routeStoreId && routeStoreId !== storeContext.currentStoreId) {
            storeChangedFromRoute = true;
            storeContext.setCurrentStore(routeStoreId);
        }
        if (storeChangedFromRoute) return;
        if (!storeContext.currentStoreId) {
            isLoading.value = false;
            return;
        }
        await loadFilterOptions();
        await loadSales();
    } catch {
        isLoading.value = false;
    }
});

watch(
    () => route.params.storeId,
    (value) => {
        const storeId = value as string | undefined;
        if (storeId && storeId !== storeContext.currentStoreId) {
            storeContext.setCurrentStore(storeId);
        }
    }
);

watch(
    () => pageSize.value,
    async () => {
        page.value = 1;
        await loadSales();
    }
);

watch(
    [statusFilter, cashierFilter, paymentMethodFilter, productFilter, channelFilter],
    async () => {
        if (isResettingFilters.value) return;
        page.value = 1;
        await loadSales();
    }
);

watch(
    () => storeContext.currentStoreId,
    async () => {
        resetAdvancedFilters();
        await loadFilterOptions();
        await loadSales();
    }
);
</script>


<style scoped>
@import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&display=swap');

.import-progress {
    display: flex;
    flex-direction: column;
    gap: 0.45rem;
    padding: 0.75rem 1rem;
    background: rgba(13, 148, 136, 0.06);
    border: 1px solid rgba(13, 148, 136, 0.22);
    border-radius: 8px;
    margin-bottom: 0.5rem;
}
.import-progress__label {
    font-size: 0.8rem;
    font-weight: 600;
    color: #0f766e;
}
.import-progress__track {
    height: 6px;
    background: rgba(13, 148, 136, 0.15);
    border-radius: 999px;
    overflow: hidden;
}
.import-progress__fill {
    height: 100%;
    background: #0d9488;
    border-radius: 999px;
    transition: width 0.15s ease;
}

.import-result {
    border-radius: 8px;
    padding: 0.75rem 1rem;
    font-size: 0.875rem;
    margin-bottom: 0.75rem;
}
.import-result--ok { background: #f0fdf4; border: 1px solid #86efac; color: #15803d; }
.import-result--warn { background: #fffbeb; border: 1px solid #fcd34d; color: #92400e; }
.import-result__summary { display: flex; justify-content: space-between; align-items: center; }
.import-result__close { background: none; border: none; cursor: pointer; font-size: 1rem; opacity: 0.6; }
.import-result__close:hover { opacity: 1; }
.import-result__errors { margin: 0.5rem 0 0; padding-left: 1.25rem; display: flex; flex-direction: column; gap: 0.2rem; max-height: 220px; overflow-y: auto; }

/* ============================================================
   TOKENS
============================================================ */
.sales-page {
    --c-text: #0f172a;
    --c-muted: #64748b;
    --c-accent: #0d9488;
    --c-accent-dark: #0f766e;
    --c-border: #e2e8f0;
    --c-surface: #ffffff;
    --c-bg: #f8fafc;
    min-height: 100vh;
    padding: 1rem 1.5rem 2rem;
    background: var(--c-bg);
    color: var(--c-text);
    font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
}

/* ============================================================
   SHELL
============================================================ */
.sales-shell {
    max-width: 1280px;
    margin: 0 auto;
    display: flex;
    flex-direction: column;
    gap: 0.85rem;
}

/* ============================================================
   HEADER
============================================================ */
.sales-header {
    display: flex;
    flex-wrap: wrap;
    gap: 1rem;
    align-items: flex-start;
    justify-content: space-between;
}

.back-link {
    display: inline-flex;
    align-items: center;
    gap: 0.25rem;
    border: none;
    background: none;
    padding: 0;
    margin-bottom: -0.4rem;
    font-size: 0.78rem;
    font-weight: 600;
    font-family: inherit;
    color: var(--c-muted);
    cursor: pointer;
    transition: color 0.15s;
    align-self: flex-start;
}

.back-link:hover { color: var(--c-accent-dark); }

.sales-title h1 {
    font-size: 1.35rem;
    font-weight: 800;
    letter-spacing: -0.025em;
    margin: 0 0 0.15rem;
    color: var(--c-text);
}

.sales-title p {
    color: var(--c-muted);
    max-width: 480px;
    line-height: 1.4;
    margin: 0;
    font-size: 0.82rem;
}

/* ============================================================
   KPI CARDS
============================================================ */
.sales-kpis {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
    align-items: flex-start;
}

.kpi-card {
    display: flex;
    flex-direction: column;
    gap: 0.15rem;
    padding: 0.55rem 0.85rem;
    background: var(--c-surface);
    border: 1px solid var(--c-border);
    border-radius: 9px;
    min-width: 100px;
    transition: border-color 0.15s;
}

.kpi-card--warn {
    border-color: #fbbf24;
    background: #fffbeb;
}

.kpi-card--skeleton {
    justify-content: center;
    gap: 0.35rem;
}

.kpi-card--skeleton .skeleton-cell {
    border-radius: 4px;
    background: linear-gradient(90deg, #e2e8f0 25%, #f1f5f9 50%, #e2e8f0 75%);
    background-size: 200% 100%;
    animation: shimmer 1.4s ease-in-out infinite;
}

.kpi-card--skeleton .skeleton-cell--kpi-lbl {
    width: 50%;
    height: 10px;
}

.kpi-card--skeleton .skeleton-cell--kpi-val {
    width: 75%;
    height: 18px;
}

.kpi-label {
    display: flex;
    align-items: center;
    gap: 0.35rem;
    font-size: 0.65rem;
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 0.08em;
    color: var(--c-muted);
}

.kpi-dot { width: 7px; height: 7px; border-radius: 50%; flex-shrink: 0; }
.kpi-dot--warn { background: #f59e0b; }

.kpi-value {
    font-size: 1.25rem;
    font-weight: 800;
    letter-spacing: -0.03em;
    color: var(--c-text);
    line-height: 1;
}

.kpi-card--warn .kpi-value { color: #92400e; }
.kpi-sub { font-size: 0.72rem; color: var(--c-muted); }

/* ============================================================
   LAYOUT
============================================================ */
.sales-main {
    display: flex;
    flex-direction: column;
    gap: 1rem;
}

/* ============================================================
   TOOLBAR (status · search · actions, then filter chips)
============================================================ */
.filter-bar {
    background: var(--c-surface);
    border: 1px solid var(--c-border);
    border-radius: 14px;
    box-shadow: 0 1px 2px rgba(15, 23, 42, 0.04);
}

.filter-bar__top {
    display: flex;
    align-items: center;
    gap: 0.75rem;
    padding: 0.75rem;
}

.filter-bar__chips {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.5rem;
    padding: 0.65rem 0.75rem;
    border-top: 1px solid var(--c-border);
    background: #fbfcfd;
    border-radius: 0 0 14px 14px;
}

.filter-bar__label {
    display: inline-flex;
    align-items: center;
    gap: 0.3rem;
    margin-right: 0.25rem;
    font-size: 0.72rem;
    font-weight: 700;
    letter-spacing: 0.06em;
    text-transform: uppercase;
    color: var(--c-muted);
}

/* Status segmented control */
.filter-pills {
    display: inline-flex;
    flex-shrink: 0;
    background: #f1f5f9;
    border-radius: 9px;
    padding: 3px;
    gap: 2px;
}

.pill {
    position: relative;
    border: none;
    background: transparent;
    height: 32px;
    padding: 0 0.85rem;
    border-radius: 7px;
    font-size: 0.8rem;
    font-weight: 600;
    font-family: 'Inter', -apple-system, sans-serif;
    color: var(--c-muted);
    cursor: pointer;
    transition: color 0.15s, background 0.15s, box-shadow 0.15s;
    display: inline-flex;
    align-items: center;
    gap: 0.35rem;
}

.pill:hover { color: var(--c-text); }

.pill.active {
    background: var(--c-surface);
    color: var(--c-accent-dark);
    box-shadow: 0 1px 3px rgba(15, 23, 42, 0.12);
}

.pill-alert-dot {
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: #f59e0b;
    flex-shrink: 0;
}

/* Search */
.search-box {
    position: relative;
    display: flex;
    align-items: center;
    flex: 1 1 auto;
    min-width: 0;
}

.search-box__icon {
    position: absolute;
    left: 0.75rem;
    color: #94a3b8;
    pointer-events: none;
    display: inline-flex;
}

.search-box__clear {
    position: absolute;
    right: 0.35rem;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 26px;
    height: 26px;
    border: none;
    border-radius: 6px;
    background: transparent;
    color: var(--c-muted);
    cursor: pointer;
}

.search-box__clear:hover { background: #e2e8f0; color: var(--c-text); }

.search-input {
    width: 100%;
    height: 38px;
    border-radius: 9px;
    border: 1px solid transparent;
    padding: 0 2.2rem 0 2.3rem;
    font-size: 0.875rem;
    font-family: 'Inter', -apple-system, sans-serif;
    color: var(--c-text);
    background: #f1f5f9;
    transition: border-color 0.15s, box-shadow 0.15s, background 0.15s;
}

.search-input::placeholder { color: #94a3b8; }
.search-input::-webkit-search-cancel-button { -webkit-appearance: none; }

.search-input:hover { background: #eef2f6; }

.search-input:focus {
    outline: none;
    background: var(--c-surface);
    border-color: var(--c-accent);
    box-shadow: 0 0 0 3px rgba(13, 148, 136, 0.12);
}

/* Export / Import */
.toolbar-actions {
    display: flex;
    gap: 0.4rem;
    flex-shrink: 0;
    padding-left: 0.75rem;
    border-left: 1px solid var(--c-border);
}

.toolbar-button {
    display: inline-flex;
    align-items: center;
    gap: 0.35rem;
    height: 38px;
    padding: 0 0.8rem;
    border: none;
    border-radius: 9px;
    background: transparent;
    color: var(--c-text);
    font-size: 0.82rem;
    font-weight: 600;
    font-family: 'Inter', -apple-system, sans-serif;
    cursor: pointer;
    white-space: nowrap;
    transition: background 0.15s, color 0.15s;
}

.toolbar-button:hover:not(:disabled) { background: rgba(13, 148, 136, 0.08); color: var(--c-accent-dark); }
.toolbar-button:disabled { opacity: 0.55; cursor: not-allowed; }
.toolbar-button--danger { color: #dc2626; }
.toolbar-button--danger:hover:not(:disabled) { background: #fef2f2; color: #b91c1c; }

/* Filter chips */
.filter-chip {
    position: relative;
    display: inline-flex;
    align-items: center;
    max-width: 240px;
    margin: 0;
}

.filter-chip__icon {
    position: absolute;
    display: inline-flex;
    color: var(--c-muted);
    pointer-events: none;
}

.filter-chip__icon { left: 0.65rem; }

.filter-chip select {
    appearance: none;
    -webkit-appearance: none;
    height: 32px;
    max-width: 100%;
    padding: 0 2.2rem 0 2rem;
    border: 1px solid var(--c-border);
    border-radius: 999px;
    background: var(--c-surface);
    color: var(--c-text);
    font-size: 0.8rem;
    font-weight: 500;
    font-family: 'Inter', -apple-system, sans-serif;
    text-overflow: ellipsis;
    cursor: pointer;
    transition: border-color 0.15s, background 0.15s, box-shadow 0.15s;
}

.filter-chip select:hover:not(:disabled) { border-color: #cbd5e1; }

.filter-chip select:focus-visible {
    outline: none;
    border-color: var(--c-accent);
    box-shadow: 0 0 0 3px rgba(13, 148, 136, 0.12);
}

.filter-chip select:disabled { color: #94a3b8; cursor: not-allowed; }

.filter-chip--active select {
    border-color: rgba(13, 148, 136, 0.45);
    background: rgba(13, 148, 136, 0.08);
    color: var(--c-accent-dark);
    font-weight: 600;
}

.filter-chip--active .filter-chip__icon { color: var(--c-accent-dark); }

.clear-filters-button {
    height: 32px;
    padding: 0 0.6rem;
    border: none;
    background: transparent;
    color: var(--c-accent-dark);
    font-size: 0.8rem;
    font-weight: 600;
    font-family: 'Inter', -apple-system, sans-serif;
    cursor: pointer;
    border-radius: 7px;
}

.clear-filters-button:hover:not(:disabled) { background: rgba(13, 148, 136, 0.08); }
.clear-filters-button:disabled { opacity: 0.55; cursor: not-allowed; }

/* ============================================================
   MAIN PANEL
============================================================ */
.sales-panel {
    background: var(--c-surface);
    border: 1px solid var(--c-border);
    border-radius: 16px;
    padding: 1.5rem;
    display: flex;
    flex-direction: column;
    gap: 1rem;
}

.panel-state {
    padding: 2rem;
    border-radius: 10px;
    background: #f1f5f9;
    color: var(--c-muted);
    font-size: 0.9rem;
    text-align: center;
}

/* ============================================================
   DATE NAVIGATOR
============================================================ */
.daily-nav {
    display: inline-flex;
    align-items: center;
    flex-shrink: 0;
    margin-left: auto;
    height: 32px;
    gap: 1px;
    padding: 2px;
    background: var(--c-surface);
    border: 1px solid var(--c-border);
    border-radius: 999px;
}

.daily-nav__arrow {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 26px;
    height: 26px;
    border: none;
    border-radius: 999px;
    background: transparent;
    color: var(--c-muted);
    cursor: pointer;
    transition: all 0.15s;
}

.daily-nav__arrow:hover:not(:disabled) {
    background: rgba(13, 148, 136, 0.1);
    color: var(--c-accent-dark);
}

.daily-nav__arrow:disabled { opacity: 0.3; cursor: not-allowed; }

.daily-nav__date {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 0.35rem;
    height: 26px;
    padding: 0 0.55rem;
    white-space: nowrap;
    border: none;
    border-radius: 999px;
    background: transparent;
    color: var(--c-text);
    font-size: 0.8rem;
    font-weight: 600;
    font-family: 'Inter', -apple-system, sans-serif;
    cursor: pointer;
    transition: background 0.15s, color 0.15s;
}

.daily-nav__date:hover { background: rgba(13, 148, 136, 0.08); color: var(--c-accent-dark); }

/* ============================================================
   TABLE
============================================================ */
.table-wrap { overflow-x: auto; }

.sales-table {
    width: 100%;
    border-collapse: collapse;
    font-size: 0.875rem;
}

.sales-table thead th {
    padding: 0.6rem 0.9rem;
    text-align: left;
    font-size: 0.68rem;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.07em;
    color: var(--c-muted);
    border-bottom: 1.5px solid var(--c-border);
    background: #f8fafc;
    white-space: nowrap;
}

.sales-table thead th.align-right { text-align: right; }

.sales-table tbody tr {
    border-bottom: 1px solid var(--c-border);
    transition: background 0.12s;
}

.sales-table tbody tr:last-child { border-bottom: none; }

.sales-table tbody tr.sales-row:hover { background: #f8fafc; }
.sales-table tbody tr.row-voided { opacity: 0.65; }

.sales-table tbody td {
    padding: 0.55rem 0.75rem;
    vertical-align: middle;
}

.receipt-number {
    font-weight: 700;
    color: var(--c-text);
    font-variant-numeric: tabular-nums;
}

.sale-meta {
    font-size: 0.78rem;
    color: var(--c-muted);
    margin-top: 0.1rem;
}

.sale-payment {
    font-size: 0.82rem;
    color: var(--c-muted);
}

.item-list {
    display: flex;
    flex-direction: column;
    gap: 0.2rem;
}

.items-col {
    width: 34%;
    min-width: 260px;
}

.item-line {
    display: flex;
    align-items: baseline;
    gap: 0.3rem;
    font-size: 0.78rem;
}

.item-qty {
    font-weight: 700;
    color: var(--c-accent-dark);
    min-width: 1.5rem;
    flex-shrink: 0;
}

.item-name {
    color: var(--c-text);
    line-height: 1.35;
    overflow-wrap: anywhere;
}

.sale-total {
    font-weight: 700;
    text-align: right;
    font-variant-numeric: tabular-nums;
}

.sale-total__was {
    font-size: 0.72rem;
    font-weight: 400;
    color: var(--c-muted);
}

.item-discount-tag {
    flex-shrink: 0;
    padding: 0 0.35rem;
    border-radius: 999px;
    background: #f0fdfa;
    color: #0f766e;
    font-size: 0.65rem;
    font-weight: 700;
}

.discount-lines {
    display: flex;
    flex-direction: column;
    gap: 0.15rem;
    margin-top: 0.35rem;
    padding-top: 0.3rem;
    border-top: 1px dashed var(--c-border);
}

.discount-line {
    display: flex;
    align-items: center;
    gap: 0.3rem;
    font-size: 0.74rem;
    color: #0f766e;
}

.discount-line__label {
    flex: 1;
    min-width: 0;
    overflow-wrap: anywhere;
}

.discount-line__amount {
    flex-shrink: 0;
    font-variant-numeric: tabular-nums;
    font-weight: 600;
}

.actions-cell {
    text-align: right;
    white-space: nowrap;
}

.row-actions {
    display: inline-flex;
    gap: 0.45rem;
    align-items: center;
    justify-content: flex-end;
}

.table-action-button {
    border: 1px solid var(--c-border);
    border-radius: 8px;
    padding: 0.45rem 0.7rem;
    background: var(--c-surface);
    color: var(--c-text);
    font-size: 0.78rem;
    font-weight: 600;
    font-family: 'Inter', -apple-system, sans-serif;
    cursor: pointer;
    transition: all 0.15s;
}

.table-action-button:hover:not(:disabled) {
    border-color: var(--c-accent);
    color: var(--c-accent-dark);
    background: rgba(13, 148, 136, 0.05);
}

.table-action-button--icon {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    padding-left: 0.5rem;
    padding-right: 0.5rem;
    color: #94a3b8;
}

.table-action-button--icon:hover:not(:disabled) {
    color: #dc2626;
    border-color: #fecaca;
    background: #fef2f2;
}

.table-action-button--danger {
    border-color: #fecaca;
    background: #fef2f2;
    color: #dc2626;
}

.table-action-button--danger:hover:not(:disabled) {
    border-color: #f87171;
    background: #fee2e2;
    color: #b91c1c;
}

.table-action-button:disabled {
    opacity: 0.55;
    cursor: not-allowed;
}

/* ============================================================
   STATUS PILLS
============================================================ */
.status-pill {
    display: inline-flex;
    align-items: center;
    padding: 0.2rem 0.65rem;
    border-radius: 999px;
    font-size: 0.68rem;
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 0.07em;
    white-space: nowrap;
}

.channel-tag {
    display: inline-block;
    margin-left: 0.35rem;
    padding: 0.05rem 0.45rem;
    border-radius: 999px;
    background: rgba(22, 163, 74, 0.12);
    color: #15803d;
    font-size: 0.7rem;
    font-weight: 700;
    vertical-align: 1px;
}

.sale-edited {
    display: inline-flex;
    align-items: center;
    gap: 0.2rem;
    margin-top: 0.2rem;
    font-size: 0.7rem;
    font-weight: 600;
    color: #b45309;
}

.status-pill--active { background: rgba(13, 148, 136, 0.1); color: var(--c-accent-dark); }
.status-pill--inactive { background: rgba(148, 163, 184, 0.15); color: #64748b; }
.status-pill--pending { background: rgba(245, 158, 11, 0.12); color: #92400e; }

.empty-state {
    text-align: center;
    padding: 2.5rem 1rem;
    color: var(--c-muted);
    font-size: 0.875rem;
}

/* ============================================================
   PAGINATION
============================================================ */
.pagination {
    display: flex;
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 0.75rem;
    padding-top: 1rem;
    border-top: 1px solid var(--c-border);
    font-size: 0.85rem;
    color: var(--c-muted);
}

.pagination-info {
    display: flex;
    align-items: center;
    gap: 1rem;
    font-size: 0.82rem;
}

.pagination-size {
    display: flex;
    align-items: center;
    gap: 0.5rem;
}

.pagination-size select {
    border: 1.5px solid var(--c-border);
    border-radius: 6px;
    padding: 0.25rem 0.5rem;
    font-size: 0.82rem;
    font-family: 'Inter', -apple-system, sans-serif;
    color: var(--c-text);
    background: var(--c-surface);
    cursor: pointer;
}

.pagination-size select:focus { outline: none; border-color: var(--c-accent); }

.pagination-controls {
    display: flex;
    align-items: center;
    gap: 0.5rem;
}

.page-indicator {
    font-size: 0.82rem;
    min-width: 50px;
    text-align: center;
}

.page-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 30px;
    height: 30px;
    border-radius: 6px;
    border: 1.5px solid var(--c-border);
    background: transparent;
    color: var(--c-text);
    cursor: pointer;
    transition: all 0.15s;
}

.page-btn:hover:not(:disabled) { border-color: var(--c-accent); color: var(--c-accent-dark); background: rgba(13, 148, 136, 0.05); }
.page-btn:disabled { opacity: 0.35; cursor: not-allowed; }

/* ============================================================
   RESPONSIVE
============================================================ */
@media (max-width: 768px) {
    .filter-bar__top { flex-wrap: wrap; }
    .search-box { order: 4; flex-basis: 100%; }
    .toolbar-actions { margin-left: auto; padding-left: 0; border-left: none; }
}

@media (max-width: 640px) {
    .sales-page { padding: 1.25rem 1rem 2.5rem; }
    .sales-title h1 { font-size: 1.5rem; }
    .filter-bar__label { display: none; }
    .toolbar-actions { gap: 0.15rem; }
    .toolbar-button { padding: 0 0.6rem; }
    .toolbar-button__text { display: none; }
    .daily-nav { flex-basis: 100%; }
    .daily-nav__date { flex: 1; }
    .filter-chip { flex: 1 1 calc(50% - 0.25rem); max-width: none; }
    .filter-chip select { width: 100%; }
}

/* ============================================================
   DATE MODAL (global — Teleport moves outside scoped DOM)
============================================================ */
:global(.date-modal-overlay) {
    position: fixed;
    inset: 0;
    background: rgba(15, 23, 42, 0.45);
    display: flex;
    align-items: center;
    justify-content: center;
    z-index: 1000;
    padding: 1rem;
}

:global(.date-modal) {
    background: #fff;
    border-radius: 16px;
    width: 100%;
    max-width: 340px;
    border: 1px solid #e2e8f0;
    box-shadow: 0 20px 50px rgba(15, 23, 42, 0.18);
    overflow: hidden;
}

:global(.date-modal__header) {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 1.1rem 1.4rem;
    border-bottom: 1px solid #e2e8f0;
}

:global(.date-modal__header h3) {
    margin: 0;
    font-size: 1rem;
    font-weight: 700;
    color: #0f172a;
    font-family: 'Inter', -apple-system, sans-serif;
}

:global(.date-modal__close) {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 30px;
    height: 30px;
    border: none;
    border-radius: 7px;
    background: transparent;
    color: #64748b;
    cursor: pointer;
    transition: all 0.15s;
}

:global(.date-modal__close:hover) { background: #f1f5f9; color: #0f172a; }

:global(.date-modal__options) {
    display: grid;
    gap: 0.45rem;
    padding: 1rem 1.4rem;
}

:global(.date-modal__option) {
    display: flex;
    align-items: center;
    gap: 0.75rem;
    padding: 0.75rem 1rem;
    border: 1.5px solid #e2e8f0;
    border-radius: 10px;
    background: #fff;
    color: #0f172a;
    font-size: 0.875rem;
    font-weight: 500;
    font-family: 'Inter', -apple-system, sans-serif;
    cursor: pointer;
    transition: all 0.15s;
}

:global(.date-modal__option:hover) { border-color: #0d9488; background: rgba(13, 148, 136, 0.05); color: #0f766e; }

:global(.date-modal__option.active) {
    border-color: #0d9488;
    background: rgba(13, 148, 136, 0.08);
    color: #0f766e;
    font-weight: 600;
}

:global(.date-modal__custom) {
    display: grid;
    gap: 0.75rem;
    padding: 0 1.4rem 1.4rem;
}

:global(.date-modal__field) {
    display: grid;
    gap: 0.35rem;
    font-size: 0.8rem;
    font-weight: 600;
    color: #0f172a;
    font-family: 'Inter', -apple-system, sans-serif;
}

:global(.date-modal__field input) {
    border: 1.5px solid #e2e8f0;
    border-radius: 8px;
    padding: 0.55rem 0.85rem;
    font-size: 0.875rem;
    font-family: 'Inter', -apple-system, sans-serif;
    color: #0f172a;
    background: #fff;
    transition: border-color 0.15s, box-shadow 0.15s;
}

:global(.date-modal__field input:focus) {
    outline: none;
    border-color: #0d9488;
    box-shadow: 0 0 0 3px rgba(13, 148, 136, 0.12);
}

:global(.date-modal__apply) {
    border: none;
    border-radius: 8px;
    padding: 0.7rem 1rem;
    background: #0d9488;
    color: #fff;
    font-size: 0.875rem;
    font-weight: 600;
    font-family: 'Inter', -apple-system, sans-serif;
    cursor: pointer;
    width: 100%;
    transition: background 0.15s;
}

:global(.date-modal__apply:hover) { background: #0f766e; }

/* Modal transition */
.modal-enter-active, .modal-leave-active { transition: opacity 0.2s ease; }
.modal-enter-from, .modal-leave-to { opacity: 0; }
</style>
