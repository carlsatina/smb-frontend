<template>
    <div class="if" :class="[`if--${size}`, { 'if--right': align === 'right', 'if--editing': editing, 'if--error': !!error }]">
        <!-- READ MODE -->
        <component
            :is="editable ? 'button' : 'span'"
            v-if="!editing"
            :type="editable ? 'button' : undefined"
            class="if__display"
            :class="{ 'if__display--editable': editable, 'if__display--empty': isEmpty && muteEmpty, 'if__display--mono': mono }"
            :title="editable ? 'Click to edit' : undefined"
            @click="editable && startEdit()"
        >
            <span class="if__text"><slot name="display">{{ isEmpty ? placeholder : (display ?? modelValue) }}</slot></span>
            <mdicon v-if="saving" name="loading" size="13" class="if__icon if__spin" />
            <mdicon v-else-if="justSaved" name="check" size="13" class="if__icon if__ok" />
            <mdicon v-else-if="editable" name="pencil-outline" size="13" class="if__icon if__pencil" />
        </component>

        <!-- EDIT MODE -->
        <template v-else>
            <select
                v-if="type === 'select'"
                ref="inputEl"
                v-model="draft"
                class="if__input"
                :disabled="saving"
                @change="commit"
                @blur="onBlur"
                @keydown="onKeydown"
            >
                <option v-for="opt in options" :key="String(opt.value)" :value="opt.value">{{ opt.label }}</option>
            </select>
            <div v-else class="if__input-wrap">
                <span v-if="prefix" class="if__affix">{{ prefix }}</span>
                <input
                    ref="inputEl"
                    v-model="draft"
                    class="if__input"
                    :class="{ 'if__input--mono': mono, 'if__input--prefixed': prefix, 'if__input--suffixed': suffix }"
                    :type="type === 'number' ? 'number' : 'text'"
                    :inputmode="type === 'number' ? 'decimal' : undefined"
                    :step="step"
                    :min="min"
                    :max="max"
                    :placeholder="inputPlaceholder ?? placeholder"
                    :disabled="saving"
                    @blur="onBlur"
                    @keydown="onKeydown"
                />
                <span v-if="suffix" class="if__affix if__affix--end">{{ suffix }}</span>
                <mdicon v-if="saving" name="loading" size="14" class="if__inline-spin if__spin" />
            </div>
        </template>
        <p v-if="error" class="if__error">{{ error }}</p>
    </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref } from 'vue';

type Value = string | number | null;

const props = withDefaults(
    defineProps<{
        modelValue: Value | undefined;
        save: (value: Value) => Promise<unknown>;
        type?: 'text' | 'number' | 'select';
        options?: { value: Value; label: string }[];
        display?: string | number | null;
        placeholder?: string;
        inputPlaceholder?: string;
        editable?: boolean;
        // Empty input saves null (otherwise empty is rejected).
        nullable?: boolean;
        // Grey out the empty state. Off when "empty" still shows a real value
        // (e.g. a channel price that follows the markup).
        muteEmpty?: boolean;
        min?: number;
        max?: number;
        // Strictly greater than min (e.g. recipe quantities must be > 0).
        exclusiveMin?: boolean;
        step?: string;
        prefix?: string;
        suffix?: string;
        align?: 'left' | 'right';
        mono?: boolean;
        size?: 'md' | 'sm' | 'kpi' | 'title';
        label?: string;
    }>(),
    {
        type: 'text',
        options: () => [],
        display: undefined,
        placeholder: 'Not set',
        inputPlaceholder: undefined,
        editable: true,
        nullable: false,
        muteEmpty: true,
        min: undefined,
        max: undefined,
        exclusiveMin: false,
        step: 'any',
        prefix: undefined,
        suffix: undefined,
        align: 'left',
        mono: false,
        size: 'md',
        label: 'This field',
    }
);

const editing = ref(false);
const saving = ref(false);
const justSaved = ref(false);
const error = ref('');
const draft = ref<Value>(null);
const inputEl = ref<HTMLInputElement | HTMLSelectElement | null>(null);
let disposed = false;
// The value the server last rejected; blurring with it unchanged just cancels.
let rejected: { value: Value } | null = null;
let savedTimer: ReturnType<typeof setTimeout> | null = null;

const isEmpty = computed(
    () => props.modelValue === null || props.modelValue === undefined || props.modelValue === ''
);

const startEdit = async () => {
    error.value = '';
    rejected = null;
    draft.value = props.modelValue ?? (props.type === 'select' ? null : '');
    editing.value = true;
    await nextTick();
    const el = inputEl.value;
    el?.focus();
    if (el instanceof HTMLInputElement) el.select();
};

const cancel = () => {
    editing.value = false;
    error.value = '';
};

const normalize = (): { ok: true; value: Value } | { ok: false; message: string } => {
    const raw = draft.value;
    if (props.type === 'select') return { ok: true, value: raw === '' ? null : raw };
    const text = raw === null || raw === undefined ? '' : String(raw).trim();
    if (text === '') {
        if (props.nullable) return { ok: true, value: null };
        return { ok: false, message: `${props.label} is required.` };
    }
    if (props.type === 'number') {
        const num = Number(text);
        if (!Number.isFinite(num)) return { ok: false, message: 'Enter a valid number.' };
        if (props.min !== undefined && (props.exclusiveMin ? num <= props.min : num < props.min)) {
            return { ok: false, message: props.exclusiveMin ? `Must be more than ${props.min}.` : `Must be at least ${props.min}.` };
        }
        if (props.max !== undefined && num > props.max) return { ok: false, message: `Must be ${props.max} or less.` };
        return { ok: true, value: num };
    }
    return { ok: true, value: text };
};

const sameAsCurrent = (value: Value) => {
    const current = props.modelValue ?? null;
    if (value === null || current === null || current === '') return value === null && (current === null || current === '');
    if (props.type === 'number') return Number(value) === Number(current);
    return String(value) === String(current);
};

const extractMessage = (err: unknown) => {
    const body = (err as { body?: { error?: { message?: string } } })?.body;
    return body?.error?.message || (err as { message?: string })?.message || 'Could not save. Try again.';
};

const commit = async () => {
    if (!editing.value || saving.value || disposed) return;
    const result = normalize();
    if (!result.ok) {
        error.value = result.message;
        return;
    }
    if (sameAsCurrent(result.value)) {
        cancel();
        return;
    }
    saving.value = true;
    error.value = '';
    try {
        await props.save(result.value);
        if (disposed) return;
        editing.value = false;
        justSaved.value = true;
        if (savedTimer) clearTimeout(savedTimer);
        savedTimer = setTimeout(() => { justSaved.value = false; }, 1400);
    } catch (err) {
        if (disposed) return;
        error.value = extractMessage(err);
        rejected = { value: result.value };
        // Re-enable before refocusing: a disabled input can't take focus, and
        // focus falling to the page would let Escape close the drawer.
        saving.value = false;
        await nextTick();
        inputEl.value?.focus();
    } finally {
        saving.value = false;
    }
};

const onBlur = () => {
    if (disposed || saving.value) return;
    // A select commits on change; leaving it untouched just closes it.
    if (props.type === 'select') {
        cancel();
        return;
    }
    // Invalid input on blur: drop the edit rather than trapping focus.
    const result = normalize();
    if (!result.ok || (rejected && rejected.value === result.value)) {
        cancel();
        return;
    }
    commit();
};

const onKeydown = (event: KeyboardEvent) => {
    if (event.key === 'Escape') {
        // Don't let the drawer close on the same keypress.
        event.preventDefault();
        event.stopPropagation();
        cancel();
    } else if (event.key === 'Enter' && props.type !== 'select') {
        event.preventDefault();
        commit();
    }
};

onBeforeUnmount(() => {
    disposed = true;
    if (savedTimer) clearTimeout(savedTimer);
});
</script>

<style scoped>
.if {
    --if-accent: #0d9488;
    min-width: 0;
    position: relative;
}

/* ---------- read mode ---------- */
.if__display {
    display: flex;
    align-items: center;
    gap: 0.35rem;
    min-height: 1.75rem;
    margin: 0 -0.4rem;
    padding: 0.15rem 0.4rem;
    width: calc(100% + 0.8rem);
    border: 1px solid transparent;
    border-radius: 6px;
    background: transparent;
    font: inherit;
    color: inherit;
    text-align: inherit;
    line-height: 1.35;
    box-sizing: border-box;
}

.if--right .if__display { justify-content: flex-end; }

.if__display--editable { cursor: text; transition: background 0.12s, border-color 0.12s; }
.if__display--editable:hover { background: #f1f5f9; }
.if__display--editable:focus-visible { outline: none; border-color: var(--if-accent); box-shadow: 0 0 0 3px rgba(13, 148, 136, 0.12); }

.if__display--empty { color: #94a3b8; font-weight: 400; }
.if__display--mono .if__text { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 0.92em; }

.if__text {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}

.if__icon { flex-shrink: 0; }
.if__pencil { color: #94a3b8; opacity: 0; transition: opacity 0.12s; }
.if__display--editable:hover .if__pencil,
.if__display--editable:focus-visible .if__pencil { opacity: 1; }
.if--right .if__pencil { order: -1; }
.if__ok { color: #059669; }

/* ---------- edit mode ---------- */
.if__input-wrap { position: relative; display: flex; align-items: center; }

.if__input {
    min-height: 1.75rem;
    margin: 0 -0.4rem;
    width: calc(100% + 0.8rem);
    padding: 0.15rem 0.4rem;
    border: 1px solid var(--if-accent);
    border-radius: 6px;
    background: #fff;
    box-shadow: 0 0 0 3px rgba(13, 148, 136, 0.12);
    font: inherit;
    color: #0f172a;
    line-height: 1.35;
    box-sizing: border-box;
    outline: none;
}

.if--right .if__input { text-align: right; }
.if__input--mono { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 0.92em; }
.if__input--prefixed { padding-left: 1.2rem; }
.if__input--suffixed { padding-right: 1.4rem; }
.if__input:disabled { opacity: 0.7; }
select.if__input { cursor: pointer; padding-right: 0.2rem; }

/* Hide number spinners: they crowd dense cells. */
.if__input::-webkit-outer-spin-button,
.if__input::-webkit-inner-spin-button { -webkit-appearance: none; margin: 0; }
.if__input[type='number'] { -moz-appearance: textfield; }

.if__affix {
    position: absolute;
    left: 0.05rem;
    color: #94a3b8;
    font-size: 0.85em;
    pointer-events: none;
    z-index: 1;
}

.if__affix--end { left: auto; right: -0.05rem; }

.if__inline-spin { position: absolute; right: -0.15rem; color: var(--if-accent); }

.if--error .if__input { border-color: #e11d48; box-shadow: 0 0 0 3px rgba(225, 29, 72, 0.12); }

.if__error {
    margin: 0.25rem 0 0;
    font-size: 0.7rem;
    font-weight: 500;
    line-height: 1.3;
    color: #be123c;
    white-space: normal;
    text-align: left;
}

.if__spin { animation: if-spin 0.8s linear infinite; }
@keyframes if-spin { to { transform: rotate(360deg); } }

/* ---------- sizes ---------- */
.if--sm .if__display,
.if--sm .if__input { min-height: 1.55rem; padding-top: 0.08rem; padding-bottom: 0.08rem; }

.if--kpi .if__display,
.if--kpi .if__input {
    font-size: 1rem;
    font-weight: 700;
    letter-spacing: -0.01em;
    font-variant-numeric: tabular-nums;
}

.if--title .if__display,
.if--title .if__input {
    font-size: 1.05rem;
    font-weight: 700;
    letter-spacing: -0.015em;
    min-height: 2rem;
}

.if--title .if__text { white-space: normal; overflow-wrap: anywhere; }
</style>
