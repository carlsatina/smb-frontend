import { apiClient } from './client';

export type SaleItemInput = {
    productId: string;
    qty: number;
    unitPrice: number;
    discount?: number;
    tax?: number;
    // Points at a LINE entry in `discounts`; the server prices that line.
    discountRef?: string;
};

export type SaleDiscountInput = {
    ref: string;
    discountTypeId: string;
    scope: 'LINE' | 'SALE';
    holderName?: string | null;
    holderIdNumber?: string | null;
    // Whole-sale Senior/PWD on a group meal.
    dinerCount?: number;
    holderCount?: number;
    // Senior/PWD: which ID the holder showed (SC or PWD).
    holderType?: string | null;
};

export type SaleDiscountDetail = {
    id: string;
    // Send back unchanged when editing so the discount keeps its original rate.
    ref: string;
    discountTypeId: string;
    scope: 'LINE' | 'SALE';
    code: string;
    name: string;
    method: 'PERCENT' | 'FIXED';
    value: number;
    removesVat: boolean;
    holderName: string | null;
    // Masked (****1234) unless you can edit sales.
    holderIdNumber: string | null;
    dinerCount: number | null;
    holderCount: number | null;
    // Discount given, excluding VAT removed.
    amount: number;
    vatRemoved: number;
};

export type SaleSummaryItem = {
    id: string;
    name: string;
    qty: number;
    discountRef?: string;
};

// Discount on a listed sale (no ID numbers in lists).
export type SaleSummaryDiscount = {
    id: string;
    code: string;
    name: string;
    scope: 'LINE' | 'SALE';
    holderName: string | null;
    dinerCount: number | null;
    holderCount: number | null;
    amount: number;
    vatRemoved: number;
};

export type SaleSummary = {
    id: string;
    receiptNumber: number | null;
    status: string;
    subtotal: number;
    discount: number;
    tax: number;
    total: number;
    paymentMethod: string;
    orderType: string;
    // Sales channel key (e.g. GRAB); null = walk-in.
    channel?: string | null;
    createdAt: string;
    finalizedAt: string | null;
    voidedAt: string | null;
    editedAt?: string | null;
    itemCount: number;
    vatRemoved?: number;
    discounts?: SaleSummaryDiscount[];
    cashier?: {
        id: string;
        fullName?: string | null;
        email: string;
    } | null;
    items: SaleSummaryItem[];
};

export type SaleDetailItem = {
    id: string;
    productId: string;
    name: string;
    qty: number;
    unitPrice: number;
    discount: number;
    tax: number;
    total: number;
    // Store price at the time of sale (unitPrice - basePrice = channel markup).
    basePrice?: number | null;
    discountRef?: string;
    vatRemoved?: number;
    vatExemptSales?: number;
    product?: {
        id: string;
        name: string;
        sku?: string | null;
        unit?: string | null;
        type?: string | null;
    } | null;
};

export type SaleDetail = {
    id: string;
    receiptNumber: number | null;
    status: string;
    subtotal: number;
    discount: number;
    tax: number;
    total: number;
    paymentMethod: string;
    orderType: string;
    // Sales channel key (e.g. GRAB); null = walk-in.
    channel?: string | null;
    createdAt: string;
    finalizedAt: string | null;
    voidedAt: string | null;
    editedAt?: string | null;
    cashier?: {
        id: string;
        fullName?: string | null;
        email: string;
    } | null;
    items: SaleDetailItem[];
    // `discount` already includes vatRemoved (it is the total reduction from subtotal).
    discounts?: SaleDiscountDetail[];
    vatRemoved?: number;
    vatExemptSales?: number;
};

type ListSalesResponse = {
    sales: SaleSummary[];
    total: number;
    page: number;
    pageSize: number;
};

const buildQuery = (params: Record<string, string | number | undefined>) => {
    const search = new URLSearchParams();
    Object.entries(params).forEach(([key, value]) => {
        if (value === undefined || value === null || value === '') return;
        search.append(key, String(value));
    });
    const query = search.toString();
    return query ? `?${query}` : '';
};

export const listSales = async (
    storeId: string,
    params: {
        status?: string;
        from?: string;
        to?: string;
        cashierId?: string;
        paymentMethod?: string;
        productId?: string;
        channel?: string;
        page?: number;
        pageSize?: number;
    } = {}
) => {
    const query = buildQuery(params as Record<string, string | number | undefined>);
    return apiClient.request<ListSalesResponse>(`/api/v1/stores/${storeId}/sales${query}`);
};

export const getSale = async (storeId: string, saleId: string) => {
    return apiClient.request<{ sale: SaleDetail }>(`/api/v1/stores/${storeId}/sales/${saleId}`);
};

export const finalizeSale = async (
    storeId: string,
    payload: {
        items: SaleItemInput[];
        paymentMethod: string;
        orderType?: string;
        customDate?: string;
        channel?: string | null;
        discounts?: SaleDiscountInput[];
    }
) => {
    return apiClient.request<{ sale: SaleDetail }>(`/api/v1/stores/${storeId}/sales/finalize`, {
        method: 'POST',
        body: payload,
    });
};

export const updateSale = async (
    storeId: string,
    saleId: string,
    payload: { items: SaleItemInput[]; paymentMethod: string; orderType: string; discounts?: SaleDiscountInput[] }
) => {
    return apiClient.request<{ sale: SaleDetail }>(`/api/v1/stores/${storeId}/sales/${saleId}`, {
        method: 'PATCH',
        body: payload,
    });
};

// Owner-only soft delete; recorded in the audit log with an optional reason.
export const deleteSale = async (storeId: string, saleId: string, reason?: string | null) => {
    return apiClient.request<{ id: string; receiptNumber: number | null; stockReturned: boolean }>(
        `/api/v1/stores/${storeId}/sales/${saleId}`,
        { method: 'DELETE', body: { reason: reason ?? null } }
    );
};

// Owner-only: soft-deletes the sales matching the list filters. The API
// requires the typed phrase and refuses if the match differs from
// expectedCount (the number the owner was shown).
export const DELETE_SALES_PHRASE = 'DELETE';

export type SaleListFilters = {
    status?: string;
    from?: string;
    to?: string;
    cashierId?: string;
    paymentMethod?: string;
    productId?: string;
    channel?: string;
};

export const deleteFilteredSales = async (
    storeId: string,
    filters: SaleListFilters,
    options: { expectedCount: number; filterSummary?: string | null; reason?: string | null }
) => {
    return apiClient.request<{ deletedCount: number; stockReturned: boolean }>(`/api/v1/stores/${storeId}/sales`, {
        method: 'DELETE',
        body: {
            ...filters,
            confirm: DELETE_SALES_PHRASE,
            expectedCount: options.expectedCount,
            filterSummary: options.filterSummary ?? null,
            reason: options.reason ?? null,
        },
    });
};

export const voidSale = async (storeId: string, saleId: string) => {
    return apiClient.request<{ sale: SaleDetail }>(`/api/v1/stores/${storeId}/sales/${saleId}/void`, {
        method: 'POST',
    });
};

export type SalesImportResult = {
    imported: number;
    failed: number;
    errors: Array<{ saleId: string; message: string }>;
};

export const importSales = (storeId: string, file: File) => {
    const formData = new FormData();
    formData.append('file', file);
    return apiClient.upload<SalesImportResult>(`/api/v1/stores/${storeId}/sales/import`, formData);
};

export const exportSales = (
    storeId: string,
    params: {
        status?: string;
        from?: string;
        to?: string;
        cashierId?: string;
        paymentMethod?: string;
        productId?: string;
        channel?: string;
    } = {}
) => {
    const query = buildQuery(params as Record<string, string | number | undefined>);
    return apiClient.download(`/api/v1/stores/${storeId}/sales/export${query}`);
};
