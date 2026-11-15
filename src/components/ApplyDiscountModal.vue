<template>
    <Modal v-if="show" width="440px" @close="emit('close')">
        <form class="ad" @submit.prevent="submit">
            <header class="ad-head">
                <div>
                    <h3>{{ mode === 'LINE' ? 'Discount item' : 'Discount whole order' }}</h3>
                    <p v-if="mode === 'LINE' && item">{{ item.name }} · {{ item.qty }} × {{ formatMoney(item.unitPrice) }}</p>
                    <p v-else>Applies to every item without its own discount.</p>
                </div>
                <button type="button" class="ad-close" aria-label="Close" @click="emit('close')">
                    <mdicon name="close" size="20" />
                </button>
            </header>

            <div v-if="types.length === 0" class="ad-empty">
                No discounts can be used here. Owners can set them up in Store Settings → Discounts.
            </div>

            <template v-else>
                <div class="ad-types" role="radiogroup" aria-label="Discount">
                    <button
                        v-for="type in types"
                        :key="type.id"
                        type="button"
                        role="radio"
                        class="ad-type"
                        :class="{ 'is-active': typeId === type.id }"
                        :aria-checked="typeId === type.id"
                        @click="typeId = type.id"
                    >
                        <strong>{{ type.name }}</strong>
                        <span>{{ describe(type) }}</span>
                    </button>
                </div>

                <template v-if="selected">
                    <label v-if="mode === 'LINE' && sameTypeHolders.length" class="ad-field">
                        <span>For</span>
                        <select v-model="attachTo">
                            <option value="">Someone new</option>
                            <option v-for="holder in sameTypeHolders" :key="holder.ref" :value="holder.ref">
                                {{ holder.label }}
                            </option>
                        </select>
                    </label>

                    <label v-if="mode === 'LINE' && item && item.qty > 1" class="ad-field">
                        <span>How many of the {{ item.qty }}?</span>
                        <div class="ad-stepper">
                            <button type="button" :disabled="qty <= 1" @click="qty -= 1">−</button>
                            <input v-model.number="qty" type="number" min="1" :max="item.qty" step="1" inputmode="numeric" />
                            <button type="button" :disabled="qty >= item.qty" @click="qty += 1">+</button>
                        </div>
                    </label>

                    <label v-if="needsDiners" class="ad-check">
                        <input v-model="sharedMeal" type="checkbox" />
                        <span>Shared meal (others at the table without {{ selected.code }})</span>
                    </label>

                    <div v-if="needsDiners && sharedMeal" class="ad-row">
                        <label class="ad-field">
                            <span>Diners at the table</span>
                            <input v-model.number="dinerCount" type="number" min="1" step="1" inputmode="numeric" />
                        </label>
                        <label class="ad-field">
                            <span>Of them, with {{ selected.code }}</span>
                            <input v-model.number="holderCount" type="number" min="1" step="1" inputmode="numeric" />
                        </label>
                        <p class="ad-hint">
                            The discount covers only their share of the bill.
                        </p>
                    </div>

                    <div v-if="selected.holderTypes?.length && !attachTo" class="ad-field">
                        <span>ID type</span>
                        <div class="ad-segment" role="radiogroup" aria-label="ID type">
                            <button
                                v-for="option in selected.holderTypes"
                                :key="option.code"
                                type="button"
                                role="radio"
                                :aria-checked="holderType === option.code"
                                :class="{ 'is-active': holderType === option.code }"
                                @click="holderType = option.code"
                            >
                                {{ option.name }}
                            </button>
                        </div>
                    </div>

                    <template v-if="!attachTo">
                        <label v-if="selected.holderName !== 'OFF'" class="ad-field">
                            <span>Name{{ selected.holderName === 'OPTIONAL' ? ' (optional)' : '' }}</span>
                            <input v-model="holderName" type="text" maxlength="120" autocomplete="off" />
                        </label>
                        <label v-if="selected.holderIdNumber !== 'OFF'" class="ad-field">
                            <span>ID number{{ selected.holderIdNumber === 'OPTIONAL' ? ' (optional)' : '' }}</span>
                            <input v-model="holderIdNumber" type="text" maxlength="120" autocomplete="off" />
                        </label>
                    </template>
                </template>

                <p v-if="error" class="ad-error">{{ error }}</p>
            </template>

            <footer class="ad-foot">
                <button type="button" class="ad-btn ad-btn--ghost" @click="emit('close')">Cancel</button>
                <button type="submit" class="ad-btn ad-btn--primary" :disabled="!selected">Apply</button>
            </footer>
        </form>
    </Modal>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import Modal from '@/components/Modal.vue';
import type { DiscountType } from '@/api/discountTypes';
import { useStoreContextStore } from '@/stores/storeContext';

export type ApplyDiscountResult = {
    discountTypeId: string;
    qty: number;
    // LINE only: add the item to this existing discount (same person) instead of a new one.
    attachTo: string | null;
    // Senior/PWD: SC or PWD.
    holderType: string | null;
    holderName: string | null;
    holderIdNumber: string | null;
    dinerCount?: number;
    holderCount?: number;
};

const props = defineProps<{
    show: boolean;
    mode: 'LINE' | 'SALE';
    types: DiscountType[];
    item?: { name: string; qty: number; unitPrice: number } | null;
    // LINE discounts already on the ticket, so a second item can go to the same person.
    holders?: Array<{ ref: string; discountTypeId: string; label: string }>;
}>();

const emit = defineEmits<{
    (e: 'close'): void;
    (e: 'apply', result: ApplyDiscountResult): void;
}>();

const storeContext = useStoreContextStore();

const typeId = ref('');
const attachTo = ref('');
const qty = ref(1);
const holderType = ref('');
const holderName = ref('');
const holderIdNumber = ref('');
const dinerCount = ref(1);
const holderCount = ref(1);
const sharedMeal = ref(false);
const error = ref('');

const selected = computed(() => props.types.find((type) => type.id === typeId.value) ?? null);
const sameTypeHolders = computed(() => (props.holders ?? []).filter((holder) => holder.discountTypeId === typeId.value));
const needsDiners = computed(() => props.mode === 'SALE' && Boolean(selected.value?.statutory));

watch(
    () => props.show,
    (show) => {
        if (!show) return;
        typeId.value = props.types.length === 1 ? props.types[0].id : '';
        attachTo.value = '';
        holderType.value = '';
        holderName.value = '';
        holderIdNumber.value = '';
        dinerCount.value = 1;
        holderCount.value = 1;
        sharedMeal.value = false;
        error.value = '';
        qty.value = 1;
    },
    { immediate: true }
);

watch(holderType, () => {
    error.value = '';
});

// A Senior/PWD discount usually covers one portion; other discounts default to the whole line.
watch(selected, (type) => {
    attachTo.value = '';
    holderType.value = '';
    error.value = '';
    qty.value = type && !type.statutory && props.item ? props.item.qty : 1;
});

const describe = (type: DiscountType) => {
    const amount = type.method === 'PERCENT' ? `${type.value}% off` : `${formatMoney(type.value)} off`;
    return type.removesVat ? `VAT-exempt, ${amount}` : amount;
};

const submit = () => {
    const type = selected.value;
    if (!type) return;
    error.value = '';
    const maxQty = props.item?.qty ?? 1;
    const count = Math.floor(Number(qty.value));
    if (props.mode === 'LINE' && (!Number.isFinite(count) || count < 1 || count > maxQty)) {
        error.value = `Enter a quantity from 1 to ${maxQty}.`;
        return;
    }
    const diners = sharedMeal.value ? Math.floor(Number(dinerCount.value)) : 1;
    const holders = sharedMeal.value ? Math.floor(Number(holderCount.value)) : 1;
    if (needsDiners.value) {
        if (!(diners >= 1) || !(holders >= 1) || holders > diners) {
            error.value = 'Diners must be at least 1, and no fewer than those with the discount.';
            return;
        }
    }
    if (!attachTo.value) {
        if (type.holderTypes?.length && !holderType.value) {
            error.value = `Choose ${type.holderTypes.map((option) => option.name).join(' or ')}.`;
            return;
        }
        if (type.holderName === 'REQUIRED' && !holderName.value.trim()) {
            error.value = 'Enter the name.';
            return;
        }
        if (type.holderIdNumber === 'REQUIRED' && !holderIdNumber.value.trim()) {
            error.value = 'Enter the ID number.';
            return;
        }
    }
    emit('apply', {
        discountTypeId: type.id,
        qty: count || 1,
        attachTo: attachTo.value || null,
        holderType: type.holderTypes?.length && !attachTo.value ? holderType.value : null,
        holderName: type.holderName === 'OFF' ? null : holderName.value.trim() || null,
        holderIdNumber: type.holderIdNumber === 'OFF' ? null : holderIdNumber.value.trim() || null,
        ...(needsDiners.value
            ? { dinerCount: diners, holderCount: holders }
            : {}),
    });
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
.ad {
    display: flex;
    flex-direction: column;
    gap: 0.9rem;
    padding: 1.1rem 1.2rem;
}

.ad-head {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    gap: 0.75rem;
}

.ad-head h3 {
    margin: 0;
    font-size: 1.05rem;
    font-weight: 700;
}

.ad-head p {
    margin: 0.2rem 0 0;
    font-size: 0.82rem;
    color: var(--c-muted, #64748b);
}

.ad-close {
    border: none;
    background: none;
    color: var(--c-muted, #64748b);
    cursor: pointer;
    padding: 0.15rem;
}

.ad-empty {
    font-size: 0.88rem;
    color: var(--c-muted, #64748b);
}

.ad-types {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(150px, 1fr));
    gap: 0.5rem;
}

.ad-type {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 0.15rem;
    padding: 0.6rem 0.75rem;
    border: 1px solid var(--c-border, #e2e8f0);
    border-radius: 10px;
    background: #fff;
    font-family: inherit;
    text-align: left;
    cursor: pointer;
}

.ad-type strong {
    font-size: 0.88rem;
    color: var(--c-text, #0f172a);
}

.ad-type span {
    font-size: 0.75rem;
    color: var(--c-muted, #64748b);
}

.ad-type.is-active {
    border-color: var(--c-accent, #0d9488);
    box-shadow: 0 0 0 3px rgba(13, 148, 136, 0.12);
    background: #f0fdfa;
}

.ad-segment {
    display: grid;
    grid-auto-flow: column;
    grid-auto-columns: 1fr;
    gap: 0.35rem;
}

.ad-segment button {
    border: 1px solid var(--c-border, #e2e8f0);
    border-radius: 8px;
    background: #fff;
    padding: 0.55rem 0.5rem;
    font-family: inherit;
    font-size: 0.85rem;
    font-weight: 600;
    color: var(--c-text, #0f172a);
    cursor: pointer;
}

.ad-segment button.is-active {
    border-color: var(--c-accent, #0d9488);
    background: #f0fdfa;
    color: var(--c-accent-dark, #0f766e);
    box-shadow: 0 0 0 3px rgba(13, 148, 136, 0.12);
}

.ad-row {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 0.6rem;
}

.ad-field {
    display: grid;
    gap: 0.3rem;
    font-size: 0.78rem;
    font-weight: 600;
    color: var(--c-muted, #64748b);
}

.ad-field input,
.ad-field select {
    border: 1px solid var(--c-border, #e2e8f0);
    border-radius: 8px;
    padding: 0.55rem 0.65rem;
    font-family: inherit;
    font-size: 0.9rem;
    color: var(--c-text, #0f172a);
    background: #fff;
    min-width: 0;
}

.ad-field input:focus,
.ad-field select:focus {
    outline: none;
    border-color: var(--c-accent, #0d9488);
    box-shadow: 0 0 0 3px rgba(13, 148, 136, 0.12);
}

.ad-stepper {
    display: grid;
    grid-template-columns: 40px minmax(0, 90px) 40px;
    gap: 0.35rem;
}

.ad-stepper input {
    text-align: center;
}

.ad-stepper button {
    border: 1px solid var(--c-border, #e2e8f0);
    border-radius: 8px;
    background: #fff;
    font-size: 1rem;
    cursor: pointer;
}

.ad-stepper button:disabled {
    opacity: 0.4;
    cursor: not-allowed;
}

.ad-check {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    font-size: 0.85rem;
    color: var(--c-text, #0f172a);
    cursor: pointer;
}

.ad-check input {
    width: 1rem;
    height: 1rem;
    accent-color: var(--c-accent, #0d9488);
}

.ad-hint {
    grid-column: 1 / -1;
    margin: 0;
    font-size: 0.75rem;
    color: var(--c-muted, #64748b);
}

.ad-error {
    margin: 0;
    color: #dc2626;
    font-size: 0.82rem;
}

.ad-foot {
    display: flex;
    justify-content: flex-end;
    gap: 0.5rem;
}

.ad-btn {
    border-radius: 8px;
    padding: 0.55rem 1.1rem;
    font-size: 0.88rem;
    font-weight: 600;
    font-family: inherit;
    cursor: pointer;
}

.ad-btn:disabled {
    opacity: 0.5;
    cursor: not-allowed;
}

.ad-btn--ghost {
    border: 1px solid var(--c-border, #e2e8f0);
    background: #fff;
    color: var(--c-text, #0f172a);
}

.ad-btn--primary {
    border: none;
    background: var(--c-accent, #0d9488);
    color: #fff;
}
</style>
