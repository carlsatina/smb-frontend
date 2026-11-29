import { apiClient } from './client';

export type StockCountCategory = 'RAW_MATERIAL' | 'PACKAGING' | 'SUPPLY' | 'PRODUCT';
export type StockCountLineStatus = 'OPEN' | 'ADJUSTED' | 'DISMISSED';

type Person = { id: string; fullName?: string | null; email: string } | null;

export type StockCountLine = {
    id: string;
    expectedQty: number;
    countedQty: number;
    // counted − system stock when the count was taken
    variance: number;
    // expected from the last count, and the gap from it (what flags use)
    baselineQty: number;
    newVariance: number;
    value: number;
    unitCost: number | null;
    thresholdPct: number;
    thresholdMinQty: number;
    flagged: boolean;
    status: StockCountLineStatus;
    resolvedBy: Person;
    resolvedAt: string | null;
    resolutionNote: string | null;
    // the item was counted again later, so only that count can be adjusted
    superseded: boolean;
};

export type DailyStockItem = {
    itemType: 'PRODUCT' | 'INGREDIENT';
    itemId: string;
    name: string;
    unit: string;
    countedQty: number | null;
    // Already adjusted or dismissed, so it can't be recounted (blind sheet).
    locked?: boolean;
    // Only for people who manage stock:
    active?: boolean;
    unitCost?: number | null;
    startQty?: number;
    deliveredQty?: number;
    usedQty?: number;
    otherQty?: number;
    endQty?: number;
    thresholdPct?: number;
    thresholdMinQty?: number;
    line?: StockCountLine | null;
};

export type DailyStock = {
    date: string;
    today: string;
    category: StockCountCategory;
    canSeeSystem: boolean;
    thresholdPct?: number;
    count: {
        id: string;
        countedAt: string;
        updatedAt: string;
        note: string | null;
        countedBy: Person;
    } | null;
    summary?: { counted: number; flagged: number; open: number; shortValue: number; surplusValue: number };
    items: DailyStockItem[];
};

export type CountDiscrepancies = {
    from: string;
    to: string;
    summary: { flagged: number; open: number; shortValue: number; surplusValue: number };
    items: Array<{
        itemType: 'PRODUCT' | 'INGREDIENT';
        itemId: string;
        name: string;
        unit: string;
        category: StockCountCategory;
        timesFlagged: number;
        netQty: number;
        netValue: number;
        lastDate: string;
    }>;
};

export const getDailyStock = (storeId: string, params: { date?: string; category: StockCountCategory }) => {
    const search = new URLSearchParams({ category: params.category });
    if (params.date) search.set('date', params.date);
    return apiClient.request<DailyStock>(`/api/v1/stores/${storeId}/stock-counts/daily?${search.toString()}`);
};

export const saveStockCount = (
    storeId: string,
    payload: {
        date: string;
        category: StockCountCategory;
        note?: string | null;
        counts: Array<{ itemId: string; countedQty: number }>;
    }
) => {
    return apiClient.request<DailyStock>(`/api/v1/stores/${storeId}/stock-counts`, { method: 'PUT', body: payload });
};

export const adjustStockCountLine = (storeId: string, lineId: string, note?: string | null) => {
    return apiClient.request<{ lineId: string; movementId: string; qtyDelta: number }>(
        `/api/v1/stores/${storeId}/stock-counts/lines/${lineId}/adjust`,
        { method: 'POST', body: { note: note || null } }
    );
};

export const dismissStockCountLine = (storeId: string, lineId: string, note?: string | null) => {
    return apiClient.request<{ lineId: string }>(`/api/v1/stores/${storeId}/stock-counts/lines/${lineId}/dismiss`, {
        method: 'POST',
        body: { note: note || null },
    });
};

export const getCountDiscrepancies = (storeId: string, params: { from: string; to: string }) => {
    const search = new URLSearchParams(params);
    return apiClient.request<CountDiscrepancies>(
        `/api/v1/stores/${storeId}/reports/count-discrepancies?${search.toString()}`
    );
};
