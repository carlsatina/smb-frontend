import { apiClient } from './client';

export type DiscountScope = 'LINE' | 'SALE' | 'BOTH';
export type DiscountMethod = 'PERCENT' | 'FIXED';
export type FieldRequirement = 'OFF' | 'OPTIONAL' | 'REQUIRED';

export type DiscountType = {
    id: string;
    code: string;
    name: string;
    // Senior/PWD: rate and VAT rule are set by law and locked.
    statutory: boolean;
    method: DiscountMethod;
    value: number;
    removesVat: boolean;
    scope: DiscountScope;
    holderName: FieldRequirement;
    holderIdNumber: FieldRequirement;
    allowOnChannels: boolean;
    roundToWhole: boolean;
    isActive: boolean;
    archived: boolean;
    sortOrder: number;
    lockedFields: string[];
    // Senior/PWD: the cashier picks one; the sale records that code (SC or PWD).
    holderTypes: Array<{ code: string; name: string }>;
    // Senior/PWD: the legal rate and VAT rule, to warn when the owner changes them.
    legalDefaults: { value: number; removesVat: boolean } | null;
};

export type DiscountTypeInput = {
    name: string;
    code: string;
    method: DiscountMethod;
    value: number;
    removesVat: boolean;
    scope: DiscountScope;
    holderName: FieldRequirement;
    holderIdNumber: FieldRequirement;
    allowOnChannels: boolean;
    roundToWhole: boolean;
    isActive: boolean;
    sortOrder?: number;
};

const base = (storeId: string) => `/api/v1/stores/${storeId}/discount-types`;

export const listDiscountTypes = (storeId: string, options: { includeArchived?: boolean } = {}) =>
    apiClient.request<{ discountTypes: DiscountType[] }>(
        `${base(storeId)}${options.includeArchived ? '?includeArchived=true' : ''}`
    );

export const createDiscountType = (storeId: string, input: DiscountTypeInput) =>
    apiClient.request<{ discountType: DiscountType }>(base(storeId), { method: 'POST', body: input });

export const updateDiscountType = (storeId: string, id: string, input: Partial<DiscountTypeInput>) =>
    apiClient.request<{ discountType: DiscountType }>(`${base(storeId)}/${id}`, { method: 'PATCH', body: input });

// Custom discounts are archived (past sales keep them); Senior/PWD can only be turned off.
export const archiveDiscountType = (storeId: string, id: string) =>
    apiClient.request<void>(`${base(storeId)}/${id}`, { method: 'DELETE' });
