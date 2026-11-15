<template>
    <div class="dt">
        <div v-if="isLoading" class="dt-state">Loading discounts…</div>
        <div v-else-if="loadError" class="dt-state dt-state--error">{{ loadError }}</div>

        <template v-else>
            <div
                v-for="card in cards"
                :key="card.uid"
                class="dt-card"
                :class="{ 'dt-card--off': !card.draft.isActive }"
            >
                <div class="dt-card-head">
                    <input
                        v-model="card.draft.name"
                        class="dt-name"
                        type="text"
                        maxlength="60"
                        placeholder="Discount name"
                        :disabled="!canEdit"
                        aria-label="Discount name"
                    />
                    <span v-if="card.statutory" class="dt-badge" title="Senior Citizen (RA 9994) and PWD (RA 10754)">
                        <mdicon name="scale-balance" size="13" />
                        Required by law
                    </span>
                    <label class="dt-switch">
                        <input v-model="card.draft.isActive" type="checkbox" :disabled="!canEdit" />
                        <span>{{ card.draft.isActive ? 'On in POS' : 'Off' }}</span>
                    </label>
                </div>

                <div class="dt-fields">
                    <label class="dt-field dt-field--code">
                        <span>Code</span>
                        <input
                            v-model="card.draft.code"
                            type="text"
                            maxlength="10"
                            placeholder="EMP"
                            :disabled="!canEdit || isLocked(card, 'code')"
                        />
                    </label>
                    <label class="dt-field">
                        <span>{{ isLocked(card, 'method') ? 'Percentage' : 'Discount' }}</span>
                        <!-- One control: the number, with its unit inside on the right. -->
                        <div class="dt-amount" :class="{ 'is-disabled': !canEdit }">
                            <input
                                v-model.number="card.draft.value"
                                type="number"
                                min="0"
                                :max="card.draft.method === 'PERCENT' ? 100 : undefined"
                                step="0.01"
                                inputmode="decimal"
                                :disabled="!canEdit || isLocked(card, 'value')"
                                :aria-label="card.draft.method === 'PERCENT' ? 'Percentage' : `Amount in ${currencySymbol}`"
                            />
                            <span v-if="isLocked(card, 'method')" class="dt-amount-unit">%</span>
                            <select
                                v-else
                                v-model="card.draft.method"
                                class="dt-amount-unit"
                                :disabled="!canEdit"
                                aria-label="Percent or fixed amount"
                            >
                                <option value="PERCENT">%</option>
                                <option value="FIXED">{{ currencySymbol }}</option>
                            </select>
                        </div>
                    </label>
                    <label class="dt-field">
                        <span>Applies to</span>
                        <select v-model="card.draft.scope" :disabled="!canEdit">
                            <option value="BOTH">Items or whole order</option>
                            <option value="LINE">Individual items</option>
                            <option value="SALE">Whole order</option>
                        </select>
                    </label>
                </div>

                <!-- Second row: what the cashier must enter about the customer. -->
                <div class="dt-fields dt-fields--holder">
                    <label class="dt-field">
                        <span>Holder name</span>
                        <select v-model="card.draft.holderName" :disabled="!canEdit">
                            <option v-for="option in REQUIREMENT_OPTIONS" :key="option.value" :value="option.value">
                                {{ option.label }}
                            </option>
                        </select>
                    </label>
                    <label class="dt-field">
                        <span>Holder ID number</span>
                        <select v-model="card.draft.holderIdNumber" :disabled="!canEdit">
                            <option v-for="option in REQUIREMENT_OPTIONS" :key="option.value" :value="option.value">
                                {{ option.label }}
                            </option>
                        </select>
                    </label>
                </div>

                <p v-if="card.holderTypes.length" class="dt-holder-types">
                    <mdicon name="card-account-details-outline" size="14" />
                    <span>
                        The cashier picks
                        <strong>{{ card.holderTypes.map((type) => `${type.name} (${type.code})`).join(' or ') }}</strong>.
                        They stay separate in reports and the Senior/PWD sales book.
                    </span>
                </p>

                <div class="dt-checks">
                    <label class="dt-check">
                        <input v-model="card.draft.removesVat" type="checkbox" :disabled="!canEdit || isLocked(card, 'removesVat')" />
                        VAT-exempt (remove VAT before discounting)
                    </label>
                    <label class="dt-check">
                        <input v-model="card.draft.roundToWhole" type="checkbox" :disabled="!canEdit" />
                        Round the discounted amount to a whole {{ currencySymbol }}
                    </label>
                    <label class="dt-check">
                        <input v-model="card.draft.allowOnChannels" type="checkbox" :disabled="!canEdit" />
                        Allow on channel orders (e.g. Grab)
                    </label>
                </div>

                <p v-if="legalWarning(card)" class="dt-warning" role="note">
                    <mdicon name="alert-outline" size="15" />
                    <span>{{ legalWarning(card) }}</span>
                </p>

                <div class="dt-preview">
                    <span>Example:</span>
                    <strong v-for="price in PREVIEW_PRICES" :key="price">
                        {{ formatMoney(price) }} → {{ formatMoney(previewTotal(card, price)) }}
                    </strong>
                    <span v-if="card.draft.removesVat && taxRate <= 0" class="dt-preview-note">
                        No VAT rate is set for this store, so there is no VAT to remove.
                    </span>
                </div>

                <div v-if="canEdit" class="dt-actions">
                    <button
                        v-if="!card.statutory"
                        type="button"
                        class="dt-remove"
                        :disabled="card.saving"
                        @click="requestRemove(card)"
                    >
                        Remove
                    </button>
                    <span class="dt-spacer"></span>
                    <span v-if="card.error" class="dt-error">{{ card.error }}</span>
                    <button
                        v-if="card.id && isDirty(card)"
                        type="button"
                        class="dt-btn dt-btn--ghost"
                        :disabled="card.saving"
                        @click="discard(card)"
                    >
                        Discard
                    </button>
                    <button
                        type="button"
                        class="dt-btn dt-btn--primary"
                        :disabled="card.saving || !isDirty(card) || !!validate(card)"
                        :title="validate(card) || undefined"
                        @click="save(card)"
                    >
                        {{ card.saving ? 'Saving…' : card.id ? 'Save' : 'Add discount' }}
                    </button>
                </div>
            </div>

            <div v-if="canEdit" class="dt-footer">
                <button type="button" class="dt-btn dt-btn--ghost" @click="addBlank">
                    <mdicon name="plus" size="16" />
                    Add discount
                </button>
            </div>
            <p v-if="!canEdit" class="dt-note">Only owners and admins with “Manage store &amp; team” can change discounts.</p>
            <p v-else class="dt-note">
                Removed discounts stay on past sales. Senior Citizen / PWD can be turned off but not removed.
            </p>
        </template>

        <ConfirmModal
            :show="Boolean(removing)"
            title="Remove discount?"
            :message="removing ? `${removing.draft.name || 'This discount'} will no longer be available in the POS. Past sales keep it.` : ''"
            confirm-text="Remove"
            variant="danger"
            :loading="removing?.saving"
            @confirm="confirmRemove"
            @cancel="removing = null"
        />
    </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import ConfirmModal from '@/components/ConfirmModal.vue';
import {
    archiveDiscountType,
    createDiscountType,
    listDiscountTypes,
    updateDiscountType,
    type DiscountType,
    type DiscountTypeInput,
} from '@/api/discountTypes';
import { useToast } from '@/composables/useToast';
import { useStoreContextStore } from '@/stores/storeContext';
import { applySaleDiscounts } from '@/utils/saleDiscounts';

defineProps<{ canEdit: boolean }>();

type Draft = Required<Omit<DiscountTypeInput, 'sortOrder'>>;
type Card = {
    uid: number;
    id: string | null;
    statutory: boolean;
    lockedFields: string[];
    holderTypes: DiscountType['holderTypes'];
    legalDefaults: DiscountType['legalDefaults'];
    saved: Draft;
    draft: Draft;
    saving: boolean;
    error: string;
};

const REQUIREMENT_OPTIONS = [
    { value: 'OFF', label: "Don't ask" },
    { value: 'OPTIONAL', label: 'Optional' },
    { value: 'REQUIRED', label: 'Required' },
] as const;
const PREVIEW_PRICES = [112, 350];

const storeContext = useStoreContextStore();
const { showToast } = useToast();

const cards = ref<Card[]>([]);
const isLoading = ref(false);
const loadError = ref('');
const removing = ref<Card | null>(null);
let uid = 0;

const taxRate = computed(() => Number(storeContext.currentStore?.defaultTaxRate ?? 0));

const toDraft = (type: DiscountType): Draft => ({
    name: type.name,
    code: type.code,
    method: type.method,
    value: type.value,
    removesVat: type.removesVat,
    scope: type.scope,
    holderName: type.holderName,
    holderIdNumber: type.holderIdNumber,
    allowOnChannels: type.allowOnChannels,
    roundToWhole: type.roundToWhole,
    isActive: type.isActive,
});

const toCard = (type: DiscountType): Card => ({
    uid: uid++,
    id: type.id,
    statutory: type.statutory,
    lockedFields: type.lockedFields,
    holderTypes: type.holderTypes ?? [],
    legalDefaults: type.legalDefaults ?? null,
    saved: toDraft(type),
    draft: toDraft(type),
    saving: false,
    error: '',
});

const load = async () => {
    const storeId = storeContext.currentStoreId;
    if (!storeId) return;
    isLoading.value = true;
    loadError.value = '';
    try {
        const { discountTypes } = await listDiscountTypes(storeId);
        cards.value = discountTypes.map(toCard);
    } catch (error: any) {
        loadError.value = error?.body?.error?.message || 'Unable to load discounts.';
    } finally {
        isLoading.value = false;
    }
};

watch(() => storeContext.currentStoreId, load, { immediate: true });

const isLocked = (card: Card, field: string) => card.lockedFields.includes(field);

const normalized = (draft: Draft) => ({
    ...draft,
    name: draft.name.trim(),
    code: draft.code.trim().toUpperCase(),
    value: Number(draft.value),
});
const isDirty = (card: Card) =>
    !card.id || JSON.stringify(normalized(card.draft)) !== JSON.stringify(normalized(card.saved));

const validate = (card: Card) => {
    const draft = normalized(card.draft);
    if (!draft.name) return 'Enter a name.';
    if (!/^[A-Z0-9_-]{1,10}$/.test(draft.code)) return 'Code: up to 10 letters, numbers, - or _.';
    if (!Number.isFinite(draft.value) || draft.value <= 0) return 'Enter an amount above 0.';
    if (draft.method === 'PERCENT' && draft.value > 100) return 'A percentage cannot be more than 100.';
    return '';
};

// Senior/PWD may be changed (e.g. 5% on basic necessities), but not by accident.
const legalWarning = (card: Card) => {
    const legal = card.legalDefaults;
    if (!legal) return '';
    const changes: string[] = [];
    if (Number(card.draft.value) !== legal.value) changes.push(`the law sets ${legal.value}%`);
    if (card.draft.removesVat !== legal.removesVat) {
        changes.push(legal.removesVat ? 'Senior/PWD purchases are normally VAT-exempt' : 'it is normally not VAT-exempt');
    }
    return changes.length
        ? `Different from the usual Senior/PWD discount: ${changes.join(', and ')}. Change this only if it applies to your store (e.g. 5% on basic necessities for groceries). Past sales keep the rate they were rung up with.`
        : '';
};

const discard = (card: Card) => {
    card.draft = { ...card.saved };
    card.error = '';
};

const addBlank = () => {
    const draft: Draft = {
        name: '',
        code: '',
        method: 'PERCENT',
        value: 10,
        removesVat: false,
        scope: 'BOTH',
        holderName: 'OFF',
        holderIdNumber: 'OFF',
        allowOnChannels: false,
        roundToWhole: false,
        isActive: true,
    };
    cards.value.push({
        uid: uid++,
        id: null,
        statutory: false,
        lockedFields: [],
        holderTypes: [],
        legalDefaults: null,
        saved: { ...draft },
        draft,
        saving: false,
        error: '',
    });
};

const save = async (card: Card) => {
    const storeId = storeContext.currentStoreId;
    if (!storeId || validate(card)) return;
    card.saving = true;
    card.error = '';
    try {
        const input = normalized(card.draft);
        const { discountType } = card.id
            ? await updateDiscountType(storeId, card.id, input)
            : await createDiscountType(storeId, input);
        Object.assign(card, toCard(discountType), { uid: card.uid });
        showToast(`${discountType.name} saved.`, 'success');
    } catch (error: any) {
        card.error = error?.body?.error?.message || 'Unable to save discount.';
    } finally {
        card.saving = false;
    }
};

const requestRemove = (card: Card) => {
    if (!card.id) {
        cards.value = cards.value.filter((entry) => entry.uid !== card.uid);
        return;
    }
    removing.value = card;
};

const confirmRemove = async () => {
    const card = removing.value;
    const storeId = storeContext.currentStoreId;
    if (!card?.id || !storeId) return;
    card.saving = true;
    try {
        await archiveDiscountType(storeId, card.id);
        cards.value = cards.value.filter((entry) => entry.uid !== card.uid);
        showToast(`${card.draft.name} removed.`, 'success');
        removing.value = null;
    } catch (error: any) {
        card.error = error?.body?.error?.message || 'Unable to remove discount.';
        removing.value = null;
    } finally {
        card.saving = false;
    }
};

// What a customer pays for one item at `price` with this discount.
const previewTotal = (card: Card, price: number) => {
    try {
        const draft = normalized(card.draft);
        const type = { ...draft, id: 'preview', statutory: false, archived: false, isActive: true, holderTypes: [] };
        const { lines } = applySaleDiscounts({
            lines: [{ qty: 1, unitPrice: price, discountRef: 'p' }],
            applications: [{ ref: 'p', discountTypeId: 'preview', scope: 'LINE' }],
            types: new Map([['preview', { ...type, scope: 'BOTH' as const }]]),
            vatRate: taxRate.value,
            isChannelSale: false,
            checkHolders: false,
        });
        return price - lines[0].discount;
    } catch {
        return price;
    }
};

const currencySymbol = computed(() => {
    const currency = storeContext.currentStore?.currency || 'PHP';
    try {
        return (
            new Intl.NumberFormat(undefined, { style: 'currency', currency })
                .formatToParts(0)
                .find((part) => part.type === 'currency')?.value ?? currency
        );
    } catch {
        return currency;
    }
});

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
.dt {
    display: flex;
    flex-direction: column;
    gap: 0.9rem;
}

.dt-state {
    padding: 1rem;
    color: var(--c-muted, #64748b);
    font-size: 0.88rem;
}

.dt-state--error {
    color: #dc2626;
}

.dt-card {
    border: 1px solid var(--c-border, #e2e8f0);
    border-radius: 12px;
    padding: 1rem;
    display: flex;
    flex-direction: column;
    gap: 0.85rem;
}

.dt-card--off {
    background: #f8fafc;
}

.dt-card-head {
    display: flex;
    align-items: center;
    gap: 0.75rem;
}

.dt-name {
    flex: 1;
    min-width: 0;
    font-size: 0.95rem;
    font-weight: 700;
}

.dt-badge {
    display: inline-flex;
    align-items: center;
    gap: 0.25rem;
    padding: 0.2rem 0.55rem;
    border-radius: 999px;
    background: #f1f5f9;
    color: var(--c-muted, #64748b);
    font-size: 0.72rem;
    font-weight: 600;
    white-space: nowrap;
}

.dt-card input[type='text'],
.dt-card input[type='number'],
.dt-card select {
    border: 1px solid var(--c-border, #e2e8f0);
    border-radius: 8px;
    padding: 0.5rem 0.65rem;
    font-family: inherit;
    font-size: 0.88rem;
    color: var(--c-text, #0f172a);
    background: #fff;
    min-width: 0;
}

.dt-card input:disabled,
.dt-card select:disabled {
    background: #f8fafc;
    color: var(--c-muted, #64748b);
}

.dt-card input:focus,
.dt-card select:focus {
    outline: none;
    border-color: var(--c-accent, #0d9488);
    box-shadow: 0 0 0 3px rgba(13, 148, 136, 0.12);
}

.dt-fields {
    display: grid;
    grid-template-columns: 100px 140px minmax(0, 260px);
    gap: 0.75rem;
    align-items: end;
}

.dt-fields--holder {
    grid-template-columns: repeat(2, minmax(0, 220px));
}

.dt-field {
    display: grid;
    gap: 0.3rem;
    font-size: 0.78rem;
    font-weight: 600;
    color: var(--c-muted, #64748b);
}

.dt-field--code input {
    text-transform: uppercase;
}

.dt-amount {
    display: flex;
    align-items: stretch;
    border: 1px solid var(--c-border, #e2e8f0);
    border-radius: 8px;
    background: #fff;
    overflow: hidden;
}

.dt-amount:focus-within {
    border-color: var(--c-accent, #0d9488);
    box-shadow: 0 0 0 3px rgba(13, 148, 136, 0.12);
}

.dt-amount.is-disabled {
    background: #f8fafc;
}

.dt-card .dt-amount input {
    flex: 1;
    width: 100%;
    border: none;
    border-radius: 0;
    box-shadow: none;
    background: transparent;
}

.dt-card .dt-amount input:focus {
    box-shadow: none;
}

/* No spinner arrows inside the combined field; typing is quicker. */
.dt-card .dt-amount input::-webkit-outer-spin-button,
.dt-card .dt-amount input::-webkit-inner-spin-button {
    -webkit-appearance: none;
    margin: 0;
}

.dt-card .dt-amount input[type='number'] {
    -moz-appearance: textfield;
    appearance: textfield;
}

.dt-card .dt-amount .dt-amount-unit {
    display: flex;
    align-items: center;
    flex-shrink: 0;
    border: none;
    border-left: 1px solid var(--c-border, #e2e8f0);
    border-radius: 0;
    background: #f8fafc;
    padding: 0 0.65rem;
    font-size: 0.85rem;
    font-weight: 600;
    color: var(--c-muted, #64748b);
}

.dt-card .dt-amount select.dt-amount-unit {
    cursor: pointer;
    box-shadow: none;
}

.dt-switch,
.dt-check {
    display: inline-flex;
    align-items: center;
    gap: 0.4rem;
    font-size: 0.82rem;
    color: var(--c-text, #0f172a);
    cursor: pointer;
}

.dt-switch {
    font-weight: 600;
    white-space: nowrap;
}

.dt-switch input,
.dt-check input {
    width: 16px;
    height: 16px;
    accent-color: var(--c-accent, #0d9488);
}

.dt-checks {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem 1.25rem;
}

.dt-holder-types,
.dt-warning {
    display: flex;
    align-items: flex-start;
    gap: 0.4rem;
    margin: 0;
    font-size: 0.8rem;
    line-height: 1.45;
}

.dt-holder-types {
    color: var(--c-muted, #64748b);
}

.dt-holder-types strong {
    color: var(--c-text, #0f172a);
    font-weight: 600;
}

.dt-warning {
    padding: 0.55rem 0.7rem;
    border-radius: 8px;
    background: #fffbeb;
    border: 1px solid #fde68a;
    color: #92400e;
}

.dt-holder-types :deep(svg),
.dt-warning :deep(svg) {
    flex-shrink: 0;
    margin-top: 0.1rem;
}

.dt-preview {
    display: flex;
    flex-wrap: wrap;
    gap: 0.35rem 0.9rem;
    align-items: baseline;
    font-size: 0.82rem;
    color: var(--c-muted, #64748b);
}

.dt-preview strong {
    color: var(--c-text, #0f172a);
    font-variant-numeric: tabular-nums;
}

.dt-preview-note {
    flex-basis: 100%;
    font-size: 0.76rem;
}

.dt-actions,
.dt-footer {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    flex-wrap: wrap;
}

.dt-spacer {
    flex: 1;
}

.dt-error {
    color: #dc2626;
    font-size: 0.8rem;
}

.dt-remove {
    border: none;
    background: none;
    padding: 0;
    color: #dc2626;
    font-size: 0.8rem;
    font-weight: 600;
    font-family: inherit;
    cursor: pointer;
}

.dt-btn {
    display: inline-flex;
    align-items: center;
    gap: 0.3rem;
    border-radius: 8px;
    padding: 0.55rem 1rem;
    font-size: 0.85rem;
    font-weight: 600;
    font-family: inherit;
    cursor: pointer;
}

.dt-btn:disabled {
    opacity: 0.5;
    cursor: not-allowed;
}

.dt-btn--ghost {
    border: 1px solid var(--c-border, #e2e8f0);
    background: #fff;
    color: var(--c-text, #0f172a);
}

.dt-btn--primary {
    border: none;
    background: var(--c-accent, #0d9488);
    color: #fff;
}

.dt-note {
    margin: 0;
    font-size: 0.8rem;
    color: var(--c-muted, #64748b);
}

@media (max-width: 900px) {
    .dt-fields {
        grid-template-columns: 100px 140px minmax(0, 1fr);
    }

    .dt-fields.dt-fields--holder {
        grid-template-columns: repeat(2, minmax(0, 1fr));
    }
}

@media (max-width: 520px) {
    .dt-fields,
    .dt-fields.dt-fields--holder {
        grid-template-columns: minmax(0, 1fr);
    }

    .dt-card-head {
        flex-wrap: wrap;
    }

    .dt-name {
        flex-basis: 100%;
    }
}
</style>
