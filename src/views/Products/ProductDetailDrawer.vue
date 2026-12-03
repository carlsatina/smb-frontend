<template>
    <Teleport to="body">
        <Transition name="pd-backdrop">
            <div v-if="open" class="pd-backdrop" />
        </Transition>
        <Transition name="pd-slide">
            <aside
                v-if="open"
                ref="panelEl"
                class="pd-drawer"
                :class="{ 'pd-drawer--resizing': isResizing }"
                :style="{ width: `${width}px` }"
                role="dialog"
                aria-modal="false"
                :aria-label="product ? `Product details: ${product.name}` : 'Product details'"
                tabindex="-1"
            >
                <div
                    class="pd-resize"
                    role="separator"
                    aria-orientation="vertical"
                    aria-label="Resize panel"
                    title="Drag to resize · double-click to reset"
                    @pointerdown="startResize"
                    @dblclick="resetWidth"
                />

                <!-- TOP BAR -->
                <header class="pd-bar">
                    <div class="pd-bar__crumb">
                        <span
                            v-if="summary"
                            class="pd-type"
                            :class="summary.type === 'RECIPE' ? 'pd-type--recipe' : 'pd-type--ready'"
                        >
                            <mdicon :name="summary.type === 'RECIPE' ? 'chef-hat' : 'package-variant-closed'" size="13" />
                            {{ summary.type === 'RECIPE' ? 'Recipe' : 'Ready-made' }}
                        </span>
                        <span v-if="summary?.sku" class="pd-bar__sku">{{ summary.sku }}</span>
                    </div>
                    <div class="pd-bar__actions">
                        <button
                            class="pd-icon"
                            :disabled="!hasPrev"
                            title="Previous product (↑ / K)"
                            aria-label="Previous product"
                            @click="emit('navigate', -1)"
                        >
                            <mdicon name="chevron-up" size="18" />
                        </button>
                        <button
                            class="pd-icon"
                            :disabled="!hasNext"
                            title="Next product (↓ / J)"
                            aria-label="Next product"
                            @click="emit('navigate', 1)"
                        >
                            <mdicon name="chevron-down" size="18" />
                        </button>
                        <span class="pd-bar__divider" aria-hidden="true" />
                        <button
                            v-if="canWrite"
                            class="pd-icon"
                            title="Edit product"
                            aria-label="Edit product"
                            @click="emit('edit', productId!)"
                        >
                            <mdicon name="pencil-outline" size="17" />
                        </button>
                        <button
                            v-if="canWrite"
                            class="pd-icon pd-icon--danger"
                            title="Delete product"
                            aria-label="Delete product"
                            @click="emit('delete', productId!)"
                        >
                            <mdicon name="trash-can-outline" size="17" />
                        </button>
                        <button class="pd-icon" title="Close (Esc)" aria-label="Close" @click="emit('close')">
                            <mdicon name="close" size="18" />
                        </button>
                    </div>
                </header>

                <div class="pd-body">
                    <!-- TITLE -->
                    <div v-if="summary" class="pd-title">
                        <h2>
                            <InlineField
                                v-if="product"
                                :key="`name-${product.id}`"
                                :model-value="product.name"
                                :save="(v) => patch({ name: String(v) })"
                                :editable="canWrite"
                                size="title"
                                label="Name"
                            />
                            <template v-else>{{ summary.name }}</template>
                        </h2>
                        <div class="pd-title__meta">
                            <button
                                v-if="canWrite && product"
                                type="button"
                                class="pd-status pd-status--toggle"
                                :class="summary.active ? 'pd-status--on' : 'pd-status--off'"
                                :disabled="statusSaving"
                                :title="summary.active ? 'Click to deactivate' : 'Click to activate'"
                                @click="toggleActive"
                            >
                                <mdicon v-if="statusSaving" name="loading" size="12" class="pd-spin" />
                                <span v-else class="pd-status__dot" />{{ summary.active ? 'Active' : 'Inactive' }}
                            </button>
                            <span v-else class="pd-status" :class="summary.active ? 'pd-status--on' : 'pd-status--off'">
                                <span class="pd-status__dot" />{{ summary.active ? 'Active' : 'Inactive' }}
                            </span>
                            <span class="pd-title__cat">
                                {{ summary.category || 'Uncategorized' }}<template v-if="summary.category && summary.subcategory"><span class="pd-sep">›</span>{{ summary.subcategory }}</template>
                            </span>
                        </div>
                        <p v-if="statusError" class="pd-inline-error pd-status-error">{{ statusError }}</p>
                    </div>

                    <div v-if="loadError" class="pd-error">
                        <mdicon name="alert-circle-outline" size="16" />
                        <span>{{ loadError }}</span>
                        <button class="pd-link" @click="load">Retry</button>
                    </div>

                    <div v-if="product" :key="product.id">
                        <!-- KPI STRIP -->
                        <div class="pd-kpis">
                            <div class="pd-kpi">
                                <span class="pd-kpi__label">Price</span>
                                <InlineField
                                    :model-value="price"
                                    :display="money(price)"
                                    :save="(v) => patch({ price: Number(v) })"
                                    :editable="canWrite"
                                    type="number"
                                    :min="0"
                                    size="kpi"
                                    label="Price"
                                />
                                <span class="pd-kpi__sub">per {{ product.unit || 'unit' }}</span>
                            </div>
                            <div class="pd-kpi">
                                <span class="pd-kpi__label">Unit cost</span>
                                <span class="pd-kpi__value">
                                    <template v-if="effectiveCost !== null">{{ unitMoney(effectiveCost) }}</template>
                                    <span v-else class="pd-muted">—</span>
                                </span>
                                <span class="pd-kpi__sub">{{ usesRecipeCost ? 'from recipe' : 'manual' }}</span>
                            </div>
                            <div class="pd-kpi">
                                <span class="pd-kpi__label">Margin</span>
                                <span class="pd-kpi__value" :class="marginTone">
                                    <template v-if="marginPct !== null">{{ marginPct.toFixed(1) }}%</template>
                                    <span v-else class="pd-muted">—</span>
                                </span>
                                <span class="pd-kpi__sub">
                                    <template v-if="marginPct !== null">{{ money(price - (effectiveCost ?? 0)) }} profit</template>
                                    <template v-else>no cost set</template>
                                </span>
                            </div>
                            <div v-if="product.type === 'READY_MADE'" class="pd-kpi">
                                <span class="pd-kpi__label">On hand</span>
                                <span class="pd-kpi__value" :class="stockTone">
                                    <template v-if="stock">{{ qty(stock.currentQty) }}</template>
                                    <span v-else-if="sectionLoading.stock" class="pd-skel pd-skel--sm" />
                                    <span v-else class="pd-muted">—</span>
                                </span>
                                <span class="pd-kpi__sub">{{ stockLabel }}</span>
                            </div>
                            <div v-else class="pd-kpi">
                                <span class="pd-kpi__label">Recipe</span>
                                <span class="pd-kpi__value" :class="{ 'pd-tone--warn': recipeLines.length === 0 && !sectionLoading.recipe }">
                                    <span v-if="sectionLoading.recipe" class="pd-skel pd-skel--sm" />
                                    <template v-else>{{ recipeLines.length }}</template>
                                </span>
                                <span class="pd-kpi__sub">ingredient{{ recipeLines.length === 1 ? '' : 's' }}</span>
                            </div>
                        </div>

                        <!-- DETAILS -->
                        <section class="pd-section">
                            <button class="pd-section__head" :aria-expanded="!collapsed.details" @click="toggle('details')">
                                <mdicon name="chevron-down" size="16" class="pd-chev" :class="{ 'pd-chev--closed': collapsed.details }" />
                                <span>Details</span>
                            </button>
                            <div v-show="!collapsed.details" class="pd-section__body">
                                <dl class="pd-grid">
                                    <div class="pd-field">
                                        <dt>SKU</dt>
                                        <dd>
                                            <InlineField :model-value="product.sku" :save="(v) => patch({ sku: v as string | null })" :editable="canWrite" nullable mono label="SKU" />
                                        </dd>
                                    </div>
                                    <div class="pd-field">
                                        <dt>Barcode</dt>
                                        <dd>
                                            <InlineField :model-value="product.barcode" :save="(v) => patch({ barcode: v as string | null })" :editable="canWrite" nullable mono label="Barcode" />
                                        </dd>
                                    </div>
                                    <div class="pd-field">
                                        <dt>Category</dt>
                                        <dd>
                                            <InlineField
                                                :model-value="product.category ?? ''"
                                                :save="(v) => patch({ category: (v as string | null) || null })"
                                                :editable="canWrite"
                                                type="select"
                                                :options="categorySelect"
                                                placeholder="Uncategorized"
                                            />
                                        </dd>
                                    </div>
                                    <div class="pd-field">
                                        <dt>Subcategory</dt>
                                        <dd>
                                            <InlineField
                                                :model-value="product.subcategory ?? ''"
                                                :save="(v) => patch({ subcategory: (v as string | null) || null })"
                                                :editable="canWrite && subcategorySelect.length > 1"
                                                type="select"
                                                :options="subcategorySelect"
                                                :placeholder="subcategorySelect.length > 1 ? 'None' : 'None configured'"
                                            />
                                        </dd>
                                    </div>
                                    <div class="pd-field">
                                        <dt>Selling unit</dt>
                                        <dd>
                                            <InlineField
                                                :model-value="product.unit"
                                                :save="(v) => patch({ unit: String(v) })"
                                                :editable="canWrite"
                                                type="select"
                                                :options="unitSelect"
                                            />
                                        </dd>
                                    </div>
                                    <div class="pd-field">
                                        <dt>Manual cost <span v-if="usesRecipeCost" class="pd-hint">not used</span></dt>
                                        <dd>
                                            <InlineField
                                                :model-value="toNum(product.cost)"
                                                :display="product.cost != null ? unitMoney(Number(product.cost)) : null"
                                                :save="(v) => patch({ cost: v as number | null })"
                                                :editable="canWrite"
                                                type="number"
                                                :min="0"
                                                nullable
                                                label="Cost"
                                            />
                                        </dd>
                                    </div>
                                    <div class="pd-field">
                                        <dt>Low stock alert</dt>
                                        <dd>
                                            <InlineField
                                                :model-value="lowStockThreshold || null"
                                                :display="lowStockThreshold ? `≤ ${qty(lowStockThreshold)} ${product.unit}` : null"
                                                :save="(v) => patch({ lowStockThreshold: v as number | null })"
                                                :editable="canWrite"
                                                type="number"
                                                :min="0"
                                                nullable
                                                :suffix="product.unit"
                                                placeholder="Store default"
                                                input-placeholder="Store default"
                                            />
                                        </dd>
                                    </div>
                                    <div class="pd-field">
                                        <dt>Count tolerance</dt>
                                        <dd>
                                            <InlineField
                                                :model-value="countVariancePct"
                                                :display="countVariancePct !== null ? `${qty(countVariancePct)}%` : null"
                                                :save="(v) => patch({ countVariancePct: v as number | null })"
                                                :editable="canWrite"
                                                type="number"
                                                :min="0"
                                                :max="100"
                                                nullable
                                                suffix="%"
                                                :placeholder="`${storeVariancePct}% (store default)`"
                                                :input-placeholder="`${storeVariancePct}`"
                                            />
                                        </dd>
                                    </div>
                                    <div class="pd-field">
                                        <dt>Count min. difference</dt>
                                        <dd>
                                            <InlineField
                                                :model-value="countVarianceMinQty"
                                                :display="countVarianceMinQty !== null ? `${qty(countVarianceMinQty)} ${product.unit}` : null"
                                                :save="(v) => patch({ countVarianceMinQty: v as number | null })"
                                                :editable="canWrite"
                                                type="number"
                                                :min="0"
                                                nullable
                                                :suffix="product.unit"
                                                placeholder="No minimum"
                                            />
                                        </dd>
                                    </div>
                                    <div class="pd-field">
                                        <dt>Created</dt>
                                        <dd class="pd-static">{{ dateTime(product.createdAt) }}</dd>
                                    </div>
                                    <div class="pd-field">
                                        <dt>Last updated</dt>
                                        <dd class="pd-static">{{ dateTime(product.updatedAt) }}</dd>
                                    </div>
                                </dl>
                            </div>
                        </section>

                        <!-- CHANNEL PRICING -->
                        <section v-if="channels.length" class="pd-section">
                            <button class="pd-section__head" :aria-expanded="!collapsed.channels" @click="toggle('channels')">
                                <mdicon name="chevron-down" size="16" class="pd-chev" :class="{ 'pd-chev--closed': collapsed.channels }" />
                                <span>Channel pricing</span>
                                <span class="pd-count">{{ channels.length + 1 }}</span>
                            </button>
                            <div v-show="!collapsed.channels" class="pd-section__body">
                                <p v-if="canWrite" class="pd-help">Click a price to set a custom one; clear it to follow the channel markup.</p>
                                <p v-if="channelError" class="pd-inline-error">{{ channelError }}</p>
                                <table class="pd-table">
                                    <thead>
                                        <tr>
                                            <th>Channel</th>
                                            <th>Rule</th>
                                            <th class="num">Price</th>
                                            <th v-if="canWrite" class="pd-col-sold">Sold</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        <tr>
                                            <td class="pd-strong">Walk-in</td>
                                            <td class="pd-muted">Base price</td>
                                            <td class="num pd-strong">{{ money(price) }}</td>
                                            <td v-if="canWrite" class="pd-col-sold">
                                                <span class="pd-switch pd-switch--on pd-switch--locked" title="Walk-in always sells every product"><span /></span>
                                            </td>
                                        </tr>
                                        <tr v-for="row in channelRows" :key="row.key" :class="{ 'pd-row--off': row.off }">
                                            <td class="pd-strong">{{ row.name }}</td>
                                            <td>
                                                <span v-if="row.off" class="pd-tag pd-tag--muted">Not sold</span>
                                                <span v-else-if="row.custom" class="pd-tag pd-tag--accent">Custom price</span>
                                                <span v-else class="pd-muted">+{{ row.markup }}% markup</span>
                                            </td>
                                            <td class="num pd-strong pd-col-price">
                                                <template v-if="row.off">—</template>
                                                <InlineField
                                                    v-else
                                                    :model-value="row.custom ? row.price : null"
                                                    :display="money(row.price)"
                                                    :save="(v) => saveChannelPrice(row.key, v as number | null)"
                                                    :editable="canWrite"
                                                    type="number"
                                                    :min="0"
                                                    nullable
                                                    :mute-empty="false"
                                                    align="right"
                                                    size="sm"
                                                    :placeholder="money(row.price)"
                                                    :input-placeholder="`${money(row.autoPrice)} (markup)`"
                                                >
                                                    <template #display>{{ money(row.price) }}</template>
                                                </InlineField>
                                            </td>
                                            <td v-if="canWrite" class="pd-col-sold">
                                                <button
                                                    type="button"
                                                    class="pd-switch"
                                                    :class="{ 'pd-switch--on': !row.off }"
                                                    role="switch"
                                                    :aria-checked="!row.off"
                                                    :aria-label="`Sell on ${row.name}`"
                                                    :disabled="channelSaving === row.key"
                                                    @click="toggleChannel(row.key)"
                                                ><span /></button>
                                            </td>
                                        </tr>
                                    </tbody>
                                </table>
                            </div>
                        </section>

                        <!-- RECIPE -->
                        <section v-if="product.type === 'RECIPE'" class="pd-section">
                            <button class="pd-section__head" :aria-expanded="!collapsed.recipe" @click="toggle('recipe')">
                                <mdicon name="chevron-down" size="16" class="pd-chev" :class="{ 'pd-chev--closed': collapsed.recipe }" />
                                <span>Recipe</span>
                                <span class="pd-count">{{ recipeLines.length }}</span>
                                <span v-if="recipeLines.length" class="pd-section__aside">{{ unitMoney(recipeCost) }} / {{ product.unit }}</span>
                            </button>
                            <div v-show="!collapsed.recipe" class="pd-section__body">
                                <div v-if="sectionLoading.recipe" class="pd-skel-rows"><span v-for="n in 3" :key="n" class="pd-skel" /></div>
                                <div v-else-if="sectionError.recipe" class="pd-inline-error">{{ sectionError.recipe }}</div>
                                <template v-else>
                                <div v-if="recipeLines.length === 0 && !newLine" class="pd-callout pd-callout--warn">
                                    <mdicon name="alert-outline" size="15" />
                                    <span>No recipe yet — sales of this product won't deduct ingredients.</span>
                                </div>
                                <div v-if="canWrite && !recipeQtyEditable" class="pd-callout pd-callout--bad">
                                    <mdicon name="alert-circle-outline" size="15" />
                                    <span>A deleted ingredient is still in this recipe. Remove it in the full editor to edit lines here.</span>
                                    <button class="pd-link" @click="emit('edit', productId!)">Open editor</button>
                                </div>
                                <p v-if="recipeActionError" class="pd-inline-error pd-action-error">{{ recipeActionError }}</p>
                                <table v-if="recipeLines.length || newLine" class="pd-table pd-table--lines">
                                    <thead>
                                        <tr>
                                            <th>Ingredient</th>
                                            <th class="num">Qty</th>
                                            <th class="num">Unit cost</th>
                                            <th class="num">Cost</th>
                                            <th v-if="canEditRecipe" class="pd-col-act"><span class="visually-hidden">Actions</span></th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        <tr v-for="line in recipeLines" :key="line.id" :class="{ 'pd-row--busy': removingLineId === line.id }">
                                            <td>
                                                <span class="pd-strong">{{ line.ingredient?.name || 'Unknown ingredient' }}</span>
                                                <span v-if="isBrokenLine(line)" class="pd-tag pd-tag--bad">{{ line.ingredient ? 'Deleted' : 'Missing' }}</span>
                                                <span v-else-if="!line.ingredient?.active" class="pd-tag pd-tag--warn">Inactive</span>
                                            </td>
                                            <td class="num pd-col-qty">
                                                <InlineField
                                                    :model-value="Number(line.qtyPerProductUnit)"
                                                    :display="qty(line.qtyPerProductUnit)"
                                                    :save="(v) => saveRecipeQty(line.id, Number(v))"
                                                    :editable="canEditRecipe"
                                                    type="number"
                                                    :min="0"
                                                    exclusive-min
                                                    align="right"
                                                    size="sm"
                                                    :suffix="line.ingredient?.unit"
                                                    label="Quantity"
                                                >
                                                    <template #display>{{ qty(line.qtyPerProductUnit) }} <span class="pd-unit">{{ line.ingredient?.unit }}</span></template>
                                                </InlineField>
                                            </td>
                                            <td class="num pd-muted">{{ unitMoney(Number(line.ingredient?.costPerUnit ?? 0)) }}</td>
                                            <td class="num">{{ unitMoney(lineCost(line.qtyPerProductUnit, line.ingredient?.costPerUnit)) }}</td>
                                            <td v-if="canEditRecipe" class="pd-col-act">
                                                <mdicon v-if="removingLineId === line.id" name="loading" size="14" class="pd-spin pd-row-spin" />
                                                <button
                                                    v-else
                                                    type="button"
                                                    class="pd-row-remove"
                                                    :disabled="recipeLines.length === 1 || removingLineId !== null"
                                                    :title="recipeLines.length === 1 ? 'A recipe needs at least one ingredient' : `Remove ${line.ingredient?.name ?? 'line'}`"
                                                    :aria-label="`Remove ${line.ingredient?.name ?? 'line'}`"
                                                    @click="removeRecipeLine(line.id)"
                                                >
                                                    <mdicon name="close" size="14" />
                                                </button>
                                            </td>
                                        </tr>

                                        <!-- NEW LINE -->
                                        <tr v-if="newLine" class="pd-draft">
                                            <td>
                                                <SearchableSelect
                                                    ref="newLineSelect"
                                                    v-model="newLine.ingredientId"
                                                    class="pd-draft__select"
                                                    :options="addLineOptions"
                                                    :disabled="newLine.saving"
                                                    :placeholder="ingredientsLoading ? 'Loading ingredients…' : 'Select ingredient…'"
                                                    search-placeholder="Search ingredients…"
                                                />
                                            </td>
                                            <td class="num">
                                                <div class="pd-draft__qty">
                                                    <input
                                                        ref="newLineQty"
                                                        v-model="newLine.qty"
                                                        type="number"
                                                        inputmode="decimal"
                                                        step="any"
                                                        min="0"
                                                        placeholder="0"
                                                        aria-label="Quantity"
                                                        :disabled="newLine.saving"
                                                        @keydown.enter.prevent="saveNewLine"
                                                        @keydown.esc.prevent.stop="cancelNewLine"
                                                    />
                                                    <span v-if="newLineChoice" class="pd-unit">{{ newLineChoice.unit }}</span>
                                                </div>
                                            </td>
                                            <td class="num pd-muted">{{ newLineChoice ? unitMoney(Number(newLineChoice.costPerUnit)) : '—' }}</td>
                                            <td class="num">{{ newLineChoice && Number(newLine.qty) > 0 ? unitMoney(lineCost(Number(newLine.qty), newLineChoice.costPerUnit)) : '—' }}</td>
                                            <td class="pd-col-act">
                                                <mdicon v-if="newLine.saving" name="loading" size="14" class="pd-spin pd-row-spin" />
                                                <button v-else type="button" class="pd-row-remove" title="Cancel (Esc)" aria-label="Cancel new line" @click="cancelNewLine">
                                                    <mdicon name="close" size="14" />
                                                </button>
                                            </td>
                                        </tr>
                                        <tr v-if="newLine" class="pd-draft-foot">
                                            <td colspan="5">
                                                <span v-if="newLine.error" class="pd-inline-error">{{ newLine.error }}</span>
                                                <span v-else class="pd-help-inline">Enter to add · Esc to cancel</span>
                                                <button type="button" class="pd-btn pd-btn--primary" :disabled="newLine.saving" @click="saveNewLine">
                                                    Add
                                                </button>
                                            </td>
                                        </tr>
                                        <tr v-if="canEditRecipe && !newLine" class="pd-addline-row">
                                            <td colspan="5">
                                                <button type="button" class="pd-addline" @click="startNewLine">
                                                    <mdicon name="plus" size="15" />
                                                    Add line
                                                </button>
                                            </td>
                                        </tr>
                                    </tbody>
                                    <tfoot v-if="recipeLines.length">
                                        <tr>
                                            <td colspan="3">Ingredient cost</td>
                                            <td class="num">{{ unitMoney(recipeCost) }}</td>
                                            <td v-if="canEditRecipe" />
                                        </tr>
                                    </tfoot>
                                </table>
                                <!-- Empty recipe: no table yet, so the button sits under the notice. -->
                                <button
                                    v-if="canEditRecipe && !newLine && recipeLines.length === 0"
                                    type="button"
                                    class="pd-addline"
                                    @click="startNewLine"
                                >
                                    <mdicon name="plus" size="15" />
                                    Add line
                                </button>
                                </template>
                            </div>
                        </section>

                        <!-- PACKAGING -->
                        <section v-if="packagingLines.length || sectionLoading.packaging" class="pd-section">
                            <button class="pd-section__head" :aria-expanded="!collapsed.packaging" @click="toggle('packaging')">
                                <mdicon name="chevron-down" size="16" class="pd-chev" :class="{ 'pd-chev--closed': collapsed.packaging }" />
                                <span>Packaging</span>
                                <span class="pd-count">{{ packagingLines.length }}</span>
                                <span v-if="packagingLines.length" class="pd-section__aside">{{ unitMoney(packagingCost) }} / {{ product.unit }}</span>
                            </button>
                            <div v-show="!collapsed.packaging" class="pd-section__body">
                                <div v-if="sectionLoading.packaging" class="pd-skel-rows"><span v-for="n in 2" :key="n" class="pd-skel" /></div>
                                <template v-else>
                                <div v-if="canWrite && !packagingQtyEditable" class="pd-callout pd-callout--bad">
                                    <mdicon name="alert-circle-outline" size="15" />
                                    <span>A deleted item is still in this packaging. Remove it in the full editor to edit quantities here.</span>
                                    <button class="pd-link" @click="emit('edit', productId!)">Open editor</button>
                                </div>
                                <table class="pd-table">
                                    <thead>
                                        <tr>
                                            <th>Item</th>
                                            <th class="num">Qty</th>
                                            <th class="num">Unit cost</th>
                                            <th class="num">Cost</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        <tr v-for="line in packagingLines" :key="line.id">
                                            <td>
                                                <span class="pd-strong">{{ line.ingredient?.name || 'Unknown item' }}</span>
                                                <span v-if="isBrokenLine(line)" class="pd-tag pd-tag--bad">{{ line.ingredient ? 'Deleted' : 'Missing' }}</span>
                                                <span v-else-if="!line.ingredient?.active" class="pd-tag pd-tag--warn">Inactive</span>
                                            </td>
                                            <td class="num pd-col-qty">
                                                <InlineField
                                                    :model-value="Number(line.qtyPerUnit)"
                                                    :display="qty(line.qtyPerUnit)"
                                                    :save="(v) => savePackagingQty(line.id, Number(v))"
                                                    :editable="canWrite && packagingQtyEditable"
                                                    type="number"
                                                    :min="0"
                                                    exclusive-min
                                                    align="right"
                                                    size="sm"
                                                    :suffix="line.ingredient?.unit"
                                                    label="Quantity"
                                                >
                                                    <template #display>{{ qty(line.qtyPerUnit) }} <span class="pd-unit">{{ line.ingredient?.unit }}</span></template>
                                                </InlineField>
                                            </td>
                                            <td class="num pd-muted">{{ unitMoney(Number(line.ingredient?.costPerUnit ?? 0)) }}</td>
                                            <td class="num">{{ unitMoney(lineCost(line.qtyPerUnit, line.ingredient?.costPerUnit)) }}</td>
                                        </tr>
                                    </tbody>
                                    <tfoot>
                                        <tr>
                                            <td colspan="3">Packaging cost</td>
                                            <td class="num">{{ unitMoney(packagingCost) }}</td>
                                        </tr>
                                    </tfoot>
                                </table>
                                </template>
                            </div>
                        </section>

                        <!-- RECENT ACTIVITY -->
                        <section v-if="product.type === 'READY_MADE'" class="pd-section">
                            <button class="pd-section__head" :aria-expanded="!collapsed.activity" @click="toggle('activity')">
                                <mdicon name="chevron-down" size="16" class="pd-chev" :class="{ 'pd-chev--closed': collapsed.activity }" />
                                <span>Recent stock activity</span>
                                <span v-if="movementTotal" class="pd-count">{{ movementTotal }}</span>
                            </button>
                            <div v-show="!collapsed.activity" class="pd-section__body">
                                <div v-if="sectionLoading.activity" class="pd-skel-rows"><span v-for="n in 3" :key="n" class="pd-skel" /></div>
                                <div v-else-if="sectionError.activity" class="pd-inline-error">{{ sectionError.activity }}</div>
                                <p v-else-if="movements.length === 0" class="pd-placeholder">No stock movements yet.</p>
                                <template v-else>
                                    <ul class="pd-activity">
                                        <li v-for="move in movements" :key="move.id">
                                            <span class="pd-move" :class="moveClass(move.type)">{{ moveLabel(move.type) }}</span>
                                            <span class="pd-activity__who">
                                                {{ move.createdBy?.fullName || move.createdBy?.email || 'System' }}
                                                <template v-if="move.counterpartStoreName"> · {{ move.counterpartStoreName }}</template>
                                            </span>
                                            <span class="pd-activity__when" :title="dateTime(move.createdAt)">{{ relative(move.createdAt) }}</span>
                                            <span class="pd-activity__qty" :class="move.qtyDelta < 0 ? 'pd-tone--bad' : 'pd-tone--good'">
                                                {{ move.qtyDelta > 0 ? '+' : '' }}{{ qty(move.qtyDelta) }}
                                            </span>
                                        </li>
                                    </ul>
                                    <RouterLink
                                        v-if="movementTotal > movements.length"
                                        class="pd-link pd-link--block"
                                        :to="`/stores/${storeId}/inventory/movements`"
                                    >
                                        View all movements →
                                    </RouterLink>
                                </template>
                            </div>
                        </section>
                    </div>

                    <!-- INITIAL LOAD SKELETON -->
                    <div v-else-if="isLoading" class="pd-loading">
                        <div class="pd-kpis">
                            <div v-for="n in 4" :key="n" class="pd-kpi"><span class="pd-skel pd-skel--sm" /><span class="pd-skel" /></div>
                        </div>
                        <div class="pd-skel-rows" style="padding: 1rem 1.1rem"><span v-for="n in 6" :key="n" class="pd-skel" /></div>
                    </div>
                </div>
            </aside>
        </Transition>
    </Teleport>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue';
import { getProduct, updateProduct, type ProductPayload, type ProductResponse } from '@/api/products';
import { listRecipeLines, updateRecipeLines, type RecipeLineResponse } from '@/api/recipes';
import { listPackagingLines, updatePackagingLines, type PackagingLineResponse } from '@/api/productPackaging';
import { listMovements, listStock, type MovementRecord, type StockItem } from '@/api/inventory';
import { useStoreContextStore } from '@/stores/storeContext';
import { activeChannels, computeChannelPrice } from '@/utils/salesChannels';
import { formatUnitCost } from '@/utils/money';
import { DEFAULT_CATEGORY_OPTIONS, DEFAULT_UNIT_OPTIONS } from '@/utils/catalogDefaults';
import { getSubcategoriesFor } from '@/utils/subcategories';
import InlineField from '@/components/InlineField.vue';
import SearchableSelect from '@/components/SearchableSelect.vue';
import { listIngredients, type IngredientResponse } from '@/api/ingredients';

// Fields the list already has, so the header renders instantly while details load.
export type ProductSummary = {
    id: string;
    name: string;
    type: string;
    sku?: string | null;
    category?: string | null;
    subcategory?: string | null;
    active?: boolean;
};

type ProductDetail = ProductResponse & {
    createdAt?: string;
    updatedAt?: string;
};

const props = defineProps<{
    productId: string | null;
    storeId: string | null;
    initial?: ProductSummary | null;
    canWrite: boolean;
    hasPrev: boolean;
    hasNext: boolean;
}>();

const emit = defineEmits<{
    close: [];
    edit: [productId: string];
    delete: [productId: string];
    navigate: [step: -1 | 1];
    updated: [product: ProductResponse];
}>();

const storeContext = useStoreContextStore();

/* ---------- width / resize ---------- */
const WIDTH_KEY = 'productDrawer.width';
const COLLAPSE_KEY = 'productDrawer.collapsed';
const DEFAULT_WIDTH = 560;
const MIN_WIDTH = 380;

const maxWidth = () => Math.max(MIN_WIDTH, Math.min(1100, window.innerWidth - 64));
const clampWidth = (value: number) => Math.round(Math.min(maxWidth(), Math.max(MIN_WIDTH, value)));
const readStoredWidth = () => {
    const stored = Number(localStorage.getItem(WIDTH_KEY));
    return Number.isFinite(stored) && stored > 0 ? stored : DEFAULT_WIDTH;
};

const width = ref(clampWidth(readStoredWidth()));
const isResizing = ref(false);
const panelEl = ref<HTMLElement | null>(null);

const startResize = (event: PointerEvent) => {
    if (event.button !== 0) return;
    event.preventDefault();
    isResizing.value = true;
    const startX = event.clientX;
    const startWidth = width.value;
    const onMove = (e: PointerEvent) => {
        width.value = clampWidth(startWidth + (startX - e.clientX));
    };
    const onUp = () => {
        isResizing.value = false;
        document.body.style.removeProperty('cursor');
        document.body.style.removeProperty('user-select');
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        localStorage.setItem(WIDTH_KEY, String(width.value));
    };
    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
};

const resetWidth = () => {
    width.value = clampWidth(DEFAULT_WIDTH);
    localStorage.setItem(WIDTH_KEY, String(width.value));
};

const onWindowResize = () => {
    width.value = clampWidth(width.value);
};

/* ---------- collapsible sections ---------- */
type SectionKey = 'details' | 'channels' | 'recipe' | 'packaging' | 'activity';
const readCollapsed = (): Record<SectionKey, boolean> => {
    const base = { details: false, channels: false, recipe: false, packaging: false, activity: false };
    try {
        return { ...base, ...JSON.parse(localStorage.getItem(COLLAPSE_KEY) || '{}') };
    } catch {
        return base;
    }
};
const collapsed = reactive(readCollapsed());
const toggle = (key: SectionKey) => {
    collapsed[key] = !collapsed[key];
    localStorage.setItem(COLLAPSE_KEY, JSON.stringify(collapsed));
};

/* ---------- data ---------- */
const open = computed(() => Boolean(props.productId));
const product = ref<ProductDetail | null>(null);
const recipeLines = ref<RecipeLineResponse[]>([]);
const packagingLines = ref<PackagingLineResponse[]>([]);
const stock = ref<StockItem | null>(null);
const movements = ref<MovementRecord[]>([]);
const movementTotal = ref(0);
const isLoading = ref(false);
const loadError = ref('');
const sectionLoading = reactive({ recipe: false, packaging: false, stock: false, activity: false });
const sectionError = reactive({ recipe: '', activity: '' });
// Inline-edit state; declared before load(), which resets the errors and runs
// immediately when the drawer opens from a ?product= link.
const statusSaving = ref(false);
const statusError = ref('');
const channelSaving = ref<string | null>(null);
const channelError = ref('');
type NewLineDraft = { ingredientId: string; qty: number | ''; saving: boolean; error: string };
const newLine = ref<NewLineDraft | null>(null);
const recipeActionError = ref('');
const removingLineId = ref<string | null>(null);

// Header falls back to the list row until the full product arrives.
const summary = computed<ProductSummary | null>(() => product.value ?? props.initial ?? null);

const errorMessage = (error: unknown, fallback: string) =>
    (error as { body?: { error?: { message?: string } } })?.body?.error?.message ||
    (error as { message?: string })?.message ||
    fallback;

// Ignore responses for a product the user has already navigated away from.
let requestSeq = 0;

const load = async () => {
    const storeId = props.storeId;
    const productId = props.productId;
    if (!storeId || !productId) return;
    const seq = ++requestSeq;
    const current = () => seq === requestSeq;

    if (product.value?.id !== productId) product.value = null;
    recipeLines.value = [];
    packagingLines.value = [];
    stock.value = null;
    movements.value = [];
    movementTotal.value = 0;
    loadError.value = '';
    statusError.value = '';
    channelError.value = '';
    newLine.value = null;
    recipeActionError.value = '';
    removingLineId.value = null;
    sectionError.recipe = '';
    sectionError.activity = '';
    isLoading.value = true;

    const type = props.initial?.type;
    sectionLoading.recipe = type === 'RECIPE';
    sectionLoading.packaging = true;
    sectionLoading.stock = type !== 'RECIPE';
    sectionLoading.activity = type !== 'RECIPE';

    const productReq = getProduct(storeId, productId)
        .then((data) => {
            if (current()) product.value = data.product as ProductDetail;
            return data.product;
        })
        .catch((error) => {
            if (current()) loadError.value = errorMessage(error, 'Unable to load this product.');
            return null;
        })
        .finally(() => {
            if (current()) isLoading.value = false;
        });

    const packagingReq = listPackagingLines(storeId, productId)
        .then((data) => { if (current()) packagingLines.value = data.lines; })
        .catch(() => { /* packaging is optional detail */ })
        .finally(() => { if (current()) sectionLoading.packaging = false; });

    // Type-specific sections need the type; use the list row when we have it so
    // everything fetches in parallel, else wait for the product.
    const resolvedType = type ?? (await productReq)?.type;
    if (!current()) return;

    const tasks: Promise<unknown>[] = [productReq, packagingReq];
    if (resolvedType === 'RECIPE') {
        sectionLoading.recipe = true;
        sectionLoading.stock = false;
        sectionLoading.activity = false;
        tasks.push(
            listRecipeLines(storeId, productId)
                .then((data) => { if (current()) recipeLines.value = data.lines; })
                .catch((error) => { if (current()) sectionError.recipe = errorMessage(error, 'Unable to load recipe.'); })
                .finally(() => { if (current()) sectionLoading.recipe = false; })
        );
    } else {
        sectionLoading.stock = true;
        sectionLoading.activity = true;
        tasks.push(
            listStock(storeId, { itemType: 'PRODUCT', itemId: productId })
                .then((data) => { if (current()) stock.value = data.stock.find((s) => s.itemId === productId) ?? null; })
                .catch(() => { /* KPI shows — */ })
                .finally(() => { if (current()) sectionLoading.stock = false; }),
            listMovements(storeId, { itemType: 'PRODUCT', itemId: productId, page: 1, pageSize: 8 })
                .then((data) => {
                    if (!current()) return;
                    movements.value = data.movements;
                    movementTotal.value = data.total;
                })
                .catch((error) => { if (current()) sectionError.activity = errorMessage(error, 'Unable to load activity.'); })
                .finally(() => { if (current()) sectionLoading.activity = false; })
        );
    }
    await Promise.all(tasks);
};

watch(
    () => [props.productId, props.storeId] as const,
    ([id]) => {
        if (id) {
            load();
            nextTick(() => {
                panelEl.value?.querySelector('.pd-body')?.scrollTo({ top: 0 });
                if (!panelEl.value?.contains(document.activeElement)) panelEl.value?.focus({ preventScroll: true });
            });
        } else {
            requestSeq++;
        }
    },
    { immediate: true }
);

defineExpose({ reload: load });

/* ---------- inline editing ---------- */
// Saves one or more fields. Throws on failure so the field can show the error.
// Ids are captured up front so a late response never lands on another product.
const patch = async (payload: Partial<ProductPayload>) => {
    const storeId = props.storeId;
    const productId = product.value?.id;
    if (!storeId || !productId) throw new Error('No product selected.');
    const data = await updateProduct(storeId, productId, payload);
    if (product.value?.id === productId) {
        product.value = { ...product.value, ...data.product } as ProductDetail;
    }
    emit('updated', data.product);
    return data.product;
};

const toggleActive = async () => {
    if (!product.value) return;
    statusSaving.value = true;
    statusError.value = '';
    try {
        await patch({ active: !product.value.active });
    } catch (error) {
        statusError.value = errorMessage(error, 'Could not change status.');
    } finally {
        statusSaving.value = false;
    }
};

const saveChannelPrice = (key: string, value: number | null) => {
    const next = { ...((product.value?.channelPrices ?? {}) as Record<string, number>) };
    if (value === null) delete next[key];
    else next[key] = value;
    return patch({ channelPrices: next });
};
const toggleChannel = async (key: string) => {
    const current = new Set(product.value?.unavailableChannels ?? []);
    if (current.has(key)) current.delete(key);
    else current.add(key);
    channelSaving.value = key;
    channelError.value = '';
    try {
        await patch({ unavailableChannels: [...current] });
    } catch (error) {
        channelError.value = errorMessage(error, 'Could not update channel.');
    } finally {
        channelSaving.value = null;
    }
};

// Recipe and packaging endpoints replace the whole list, so every save sends
// every line. Saves run one at a time, each built from the result of the one
// before, so a quick second edit can't resend a stale quantity for the first.
// Lines whose ingredient was deleted would make the server reject the whole
// list, so editing is turned off until they're removed in the full editor.
type LineWithIngredient = { ingredient?: { deletedAt?: string | null } | null };
const isBrokenLine = (line: LineWithIngredient) => !line.ingredient || Boolean(line.ingredient.deletedAt);
const recipeQtyEditable = computed(() => !recipeLines.value.some(isBrokenLine));
const packagingQtyEditable = computed(() => !packagingLines.value.some(isBrokenLine));

const serialQueue = () => {
    let tail: Promise<unknown> = Promise.resolve();
    return <T>(task: () => Promise<T>): Promise<T> => {
        const run = tail.then(task);
        tail = run.catch(() => undefined);
        return run;
    };
};
const enqueueRecipe = serialQueue();
const enqueuePackaging = serialQueue();

const saveRecipeQty = (lineId: string, value: number) => {
    const storeId = props.storeId;
    const productId = product.value?.id;
    if (!storeId || !productId) return Promise.reject(new Error('No product selected.'));
    return enqueueRecipe(async () => {
        if (product.value?.id !== productId) throw new Error('The product changed before this could save.');
        const lines = recipeLines.value.map((line) => ({
            ingredientId: line.ingredientId,
            qtyPerProductUnit: line.id === lineId ? value : Number(line.qtyPerProductUnit),
        }));
        const data = await updateRecipeLines(storeId, productId, lines);
        if (product.value?.id === productId) recipeLines.value = data.lines;
    });
};
const savePackagingQty = (lineId: string, value: number) => {
    const storeId = props.storeId;
    const productId = product.value?.id;
    if (!storeId || !productId) return Promise.reject(new Error('No product selected.'));
    return enqueuePackaging(async () => {
        if (product.value?.id !== productId) throw new Error('The product changed before this could save.');
        const lines = packagingLines.value.map((line) => ({
            ingredientId: line.ingredientId,
            qtyPerUnit: line.id === lineId ? value : Number(line.qtyPerUnit),
        }));
        const data = await updatePackagingLines(storeId, productId, lines);
        if (product.value?.id === productId) packagingLines.value = data.lines;
    });
};

/* ---------- add / remove recipe lines ---------- */
const canEditRecipe = computed(() => props.canWrite && recipeQtyEditable.value);

const newLineSelect = ref<{ open: () => void } | null>(null);
const newLineQty = ref<HTMLInputElement | null>(null);

// Ingredient choices load on first use and are cached per store.
const ingredientChoices = ref<IngredientResponse[]>([]);
const ingredientsLoading = ref(false);
let ingredientsStoreId: string | null = null;
const ensureIngredients = async () => {
    const storeId = props.storeId;
    if (!storeId || ingredientsStoreId === storeId) return;
    ingredientsLoading.value = true;
    try {
        const data = await listIngredients(storeId);
        if (props.storeId !== storeId) return;
        ingredientChoices.value = data.ingredients
            .filter((ingredient) => ingredient.category !== 'SUPPLY') // supplies never go in recipes
            .sort((a, b) => a.name.localeCompare(b.name));
        ingredientsStoreId = storeId;
    } catch (error) {
        if (newLine.value) newLine.value.error = errorMessage(error, 'Unable to load ingredients.');
    } finally {
        ingredientsLoading.value = false;
    }
};

const addLineOptions = computed(() => {
    const used = new Set(recipeLines.value.map((line) => line.ingredientId));
    return ingredientChoices.value
        .filter((ingredient) => !used.has(ingredient.id))
        .map((ingredient) => ({ value: ingredient.id, label: `${ingredient.name} (${ingredient.unit})` }));
});
const newLineChoice = computed(() =>
    ingredientChoices.value.find((ingredient) => ingredient.id === newLine.value?.ingredientId) ?? null
);

const startNewLine = async () => {
    recipeActionError.value = '';
    newLine.value = { ingredientId: '', qty: '', saving: false, error: '' };
    await nextTick();
    newLineSelect.value?.open();
    await ensureIngredients();
};
const cancelNewLine = () => {
    newLine.value = null;
};

// Picking an ingredient moves straight on to its quantity.
watch(
    () => newLine.value?.ingredientId,
    (id) => {
        if (id) nextTick(() => newLineQty.value?.focus());
    }
);

// The list row's "No recipe" badge reads recipeLineCount.
const syncRecipeCount = () => {
    if (product.value) emit('updated', { ...product.value, recipeLineCount: recipeLines.value.length });
};

const saveNewLine = async () => {
    const draft = newLine.value;
    if (!draft || draft.saving) return;
    const qtyValue = Number(draft.qty);
    if (!draft.ingredientId) {
        draft.error = 'Select an ingredient.';
        return;
    }
    if (draft.qty === '' || !Number.isFinite(qtyValue) || qtyValue <= 0) {
        draft.error = 'Quantity must be greater than zero.';
        newLineQty.value?.focus();
        return;
    }
    const storeId = props.storeId;
    const productId = product.value?.id;
    if (!storeId || !productId) return;
    draft.saving = true;
    draft.error = '';
    try {
        await enqueueRecipe(async () => {
            if (product.value?.id !== productId) throw new Error('The product changed before this could save.');
            const lines = [
                ...recipeLines.value.map((line) => ({
                    ingredientId: line.ingredientId,
                    qtyPerProductUnit: Number(line.qtyPerProductUnit),
                })),
                { ingredientId: draft.ingredientId, qtyPerProductUnit: qtyValue },
            ];
            const data = await updateRecipeLines(storeId, productId, lines);
            if (product.value?.id === productId) recipeLines.value = data.lines;
        });
        if (newLine.value === draft) newLine.value = null;
        syncRecipeCount();
    } catch (error) {
        draft.saving = false;
        draft.error = errorMessage(error, 'Could not add the line.');
        // The input was disabled while saving; give focus back so Enter/Esc work.
        await nextTick();
        newLineQty.value?.focus();
    }
};

// Removing the last line would empty the recipe, which the server answers by
// deactivating the product, so the last line can only go via the full editor.
const removeRecipeLine = async (lineId: string) => {
    const storeId = props.storeId;
    const productId = product.value?.id;
    if (!storeId || !productId || recipeLines.value.length <= 1) return;
    removingLineId.value = lineId;
    recipeActionError.value = '';
    try {
        await enqueueRecipe(async () => {
            if (product.value?.id !== productId) throw new Error('The product changed before this could save.');
            const lines = recipeLines.value
                .filter((line) => line.id !== lineId)
                .map((line) => ({ ingredientId: line.ingredientId, qtyPerProductUnit: Number(line.qtyPerProductUnit) }));
            const data = await updateRecipeLines(storeId, productId, lines);
            if (product.value?.id === productId) recipeLines.value = data.lines;
        });
        syncRecipeCount();
    } catch (error) {
        recipeActionError.value = errorMessage(error, 'Could not remove the line.');
    } finally {
        removingLineId.value = null;
    }
};

// Select options; the current value is kept even if it was removed from settings.
const withCurrent = (list: string[], current?: string | null) =>
    current && !list.some((entry) => entry.toLowerCase() === current.toLowerCase()) ? [...list, current] : list;
const categorySelect = computed(() => {
    const store = storeContext.currentStore;
    const list = store?.categoryOptions?.length ? store.categoryOptions : DEFAULT_CATEGORY_OPTIONS;
    return [
        { value: '', label: 'Uncategorized' },
        ...withCurrent(list, product.value?.category).map((c) => ({ value: c, label: c })),
    ];
});
const subcategorySelect = computed(() => {
    const list = getSubcategoriesFor(storeContext.currentStore?.subcategoryOptions, product.value?.category);
    return [
        { value: '', label: 'None' },
        ...withCurrent(list, product.value?.subcategory).map((c) => ({ value: c, label: c })),
    ];
});
const unitSelect = computed(() => {
    const store = storeContext.currentStore;
    const list = store?.unitOptions?.length ? store.unitOptions : DEFAULT_UNIT_OPTIONS;
    return withCurrent(list, product.value?.unit).map((u) => ({ value: u, label: u }));
});

/* ---------- derived ---------- */
const currency = computed(() => storeContext.currentStore?.currency || 'USD');
const timeZone = computed(() => storeContext.currentStore?.timezone || undefined);
const storeVariancePct = computed(() => storeContext.currentStore?.countVariancePct ?? 5);

const price = computed(() => Number(product.value?.price ?? 0));
const toNum = (value: unknown) => (value === null || value === undefined || value === '' ? null : Number(value));
const lowStockThreshold = computed(() => toNum(product.value?.lowStockThreshold));
const countVariancePct = computed(() => toNum(product.value?.countVariancePct));
const countVarianceMinQty = computed(() => toNum(product.value?.countVarianceMinQty));

const lineCost = (qtyValue: number | string, costPerUnit: number | string | undefined) =>
    Number(qtyValue) * Number(costPerUnit ?? 0);

const recipeCost = computed(() =>
    recipeLines.value.reduce((sum, line) => sum + lineCost(line.qtyPerProductUnit, line.ingredient?.costPerUnit), 0)
);
const packagingCost = computed(() =>
    packagingLines.value.reduce((sum, line) => sum + lineCost(line.qtyPerUnit, line.ingredient?.costPerUnit), 0)
);

// Mirrors the product form: recipes with lines are costed from ingredients,
// everything else uses the manual cost field.
const usesRecipeCost = computed(() => product.value?.type === 'RECIPE' && recipeLines.value.length > 0);
const effectiveCost = computed<number | null>(() => {
    if (usesRecipeCost.value) return recipeCost.value;
    const cost = toNum(product.value?.cost);
    return cost && cost > 0 ? cost : null;
});
const marginPct = computed(() => {
    if (!price.value || effectiveCost.value === null) return null;
    return ((price.value - effectiveCost.value) / price.value) * 100;
});
const marginTone = computed(() => {
    if (marginPct.value === null) return '';
    if (marginPct.value < 0) return 'pd-tone--bad';
    if (marginPct.value < 30) return 'pd-tone--warn';
    return 'pd-tone--good';
});

const effectiveLowStock = computed(() => {
    // Read the product (not the stock snapshot) so an inline edit applies at once.
    const own = Number(lowStockThreshold.value ?? 0);
    return own > 0 ? own : Number(storeContext.currentStore?.lowStockThreshold ?? 0);
});
const stockTone = computed(() => {
    if (!stock.value) return '';
    const onHand = Number(stock.value.currentQty);
    if (onHand <= 0) return 'pd-tone--bad';
    if (effectiveLowStock.value > 0 && onHand <= effectiveLowStock.value) return 'pd-tone--warn';
    return '';
});
const stockLabel = computed(() => {
    const unit = product.value?.unit || 'units';
    if (!stock.value) return unit;
    const onHand = Number(stock.value.currentQty);
    if (onHand <= 0) return 'out of stock';
    if (effectiveLowStock.value > 0 && onHand <= effectiveLowStock.value) return 'low stock';
    return unit;
});

const channels = computed(() => activeChannels(storeContext.currentStore?.salesChannels));
const channelRows = computed(() => {
    const overrides = (product.value?.channelPrices ?? {}) as Record<string, number>;
    const off = new Set(product.value?.unavailableChannels ?? []);
    return channels.value.map((channel) => {
        const override = overrides[channel.key];
        const custom = override !== undefined && override !== null && Number.isFinite(Number(override));
        return {
            key: channel.key,
            name: channel.name,
            off: off.has(channel.key),
            custom,
            markup: channel.markupPercent,
            price: computeChannelPrice(price.value, channel, custom ? Number(override) : null),
            autoPrice: computeChannelPrice(price.value, channel),
        };
    });
});

/* ---------- formatting ---------- */
const money = (value: number) => {
    try {
        return new Intl.NumberFormat(undefined, { style: 'currency', currency: currency.value }).format(value || 0);
    } catch {
        return new Intl.NumberFormat(undefined, { style: 'currency', currency: 'USD' }).format(value || 0);
    }
};
const unitMoney = (value: number) => formatUnitCost(value, currency.value);
const qty = (value: number | string) =>
    new Intl.NumberFormat(undefined, { maximumFractionDigits: 4 }).format(Number(value) || 0);

const dateTime = (iso?: string) => {
    if (!iso) return '—';
    try {
        return new Intl.DateTimeFormat(undefined, {
            dateStyle: 'medium',
            timeStyle: 'short',
            timeZone: timeZone.value,
        }).format(new Date(iso));
    } catch {
        return new Date(iso).toLocaleString();
    }
};

const relativeFmt = new Intl.RelativeTimeFormat(undefined, { numeric: 'auto' });
const relative = (iso: string) => {
    const diffSec = (new Date(iso).getTime() - Date.now()) / 1000;
    const abs = Math.abs(diffSec);
    if (abs < 60) return 'just now';
    if (abs < 3600) return relativeFmt.format(Math.round(diffSec / 60), 'minute');
    if (abs < 86400) return relativeFmt.format(Math.round(diffSec / 3600), 'hour');
    if (abs < 86400 * 7) return relativeFmt.format(Math.round(diffSec / 86400), 'day');
    try {
        return new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', timeZone: timeZone.value }).format(new Date(iso));
    } catch {
        return new Date(iso).toLocaleDateString();
    }
};

const MOVE_LABELS: Record<string, string> = {
    SALE: 'Sale',
    STOCK_ADJUSTMENT: 'Adjustment',
    PURCHASE_RECEIPT: 'Purchase',
    VOID: 'Void',
    REFUND: 'Refund',
    WASTE: 'Waste',
    USAGE: 'Usage',
    TRANSFER_IN: 'Transfer in',
    TRANSFER_OUT: 'Transfer out',
};
const moveLabel = (type: string) => MOVE_LABELS[type] ?? type.replace(/_/g, ' ').toLowerCase();
const moveClass = (type: string) => {
    if (type === 'SALE') return 'pd-move--sale';
    if (type === 'PURCHASE_RECEIPT') return 'pd-move--in';
    if (type.startsWith('TRANSFER')) return 'pd-move--transfer';
    if (type === 'WASTE' || type === 'USAGE') return 'pd-move--waste';
    if (type === 'VOID' || type === 'REFUND') return 'pd-move--void';
    return 'pd-move--default';
};

/* ---------- keyboard ---------- */
const isTypingTarget = (target: EventTarget | null) => {
    const el = target as HTMLElement | null;
    if (!el) return false;
    return el.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName);
};

const onKeydown = (event: KeyboardEvent) => {
    if (!open.value || event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return;
    // Leave keys alone while a modal (e.g. delete confirm) is on top.
    if (document.querySelector('.confirm-overlay, .modal, [role="alertdialog"]')) return;
    // Inputs own their keys: Escape in the list's search box clears the search,
    // and an inline edit's Escape cancels the edit (it stops propagation itself).
    if (isTypingTarget(event.target)) return;
    if (event.key === 'Escape') {
        if (panelEl.value?.querySelector('.if--editing')) return;
        // An open "add line" row is cancelled first; the next Escape closes.
        if (newLine.value && !newLine.value.saving) {
            cancelNewLine();
            return;
        }
        emit('close');
        return;
    }
    // Arrows scroll normally inside the drawer's content; J/K always step.
    const inBody = (event.target as Element | null)?.closest?.('.pd-body');
    const isArrow = event.key === 'ArrowDown' || event.key === 'ArrowUp';
    if (isArrow && inBody) return;
    if ((event.key === 'ArrowDown' || event.key === 'j') && props.hasNext) {
        event.preventDefault();
        emit('navigate', 1);
    } else if ((event.key === 'ArrowUp' || event.key === 'k') && props.hasPrev) {
        event.preventDefault();
        emit('navigate', -1);
    } else if (event.key === 'e' && props.canWrite && props.productId) {
        event.preventDefault();
        emit('edit', props.productId);
    }
};

/* ---------- click outside ---------- */
// Clicking anywhere outside closes the drawer, except on a product row (that
// switches products) or on layers stacked above it (confirm dialogs, modals,
// toasts). Uses pointerdown so a text selection dragged out of the drawer
// doesn't count; an inline edit in progress still saves on blur.
// .ss-menu: the ingredient picker's dropdown is teleported to <body>.
const KEEP_OPEN_SELECTOR = '[data-product-id], .confirm-overlay, .modal, [role="alertdialog"], .snackbar, .ss-menu';
const onPointerDown = (event: PointerEvent) => {
    if (!open.value || isResizing.value || event.button !== 0) return;
    const target = event.target as Element | null;
    if (!target || !target.isConnected) return;
    if (panelEl.value?.contains(target)) return;
    if (target.closest(KEEP_OPEN_SELECTOR)) return;
    emit('close');
};

onMounted(() => {
    document.addEventListener('pointerdown', onPointerDown, true);
    window.addEventListener('keydown', onKeydown);
    window.addEventListener('resize', onWindowResize);
});
onBeforeUnmount(() => {
    document.removeEventListener('pointerdown', onPointerDown, true);
    window.removeEventListener('keydown', onKeydown);
    window.removeEventListener('resize', onWindowResize);
});
</script>

<style scoped>
/* ============================================================
   SHELL
============================================================ */
.pd-backdrop {
    position: fixed;
    inset: 0;
    z-index: 940;
    background: rgba(15, 23, 42, 0.18);
}

/* On desktop the list stays usable beside the drawer: click any row to switch. */
@media (min-width: 900px) {
    .pd-backdrop { display: none; }
}

.pd-drawer {
    --c-text: #0f172a;
    --c-muted: #64748b;
    --c-faint: #94a3b8;
    --c-accent: #0d9488;
    --c-accent-dark: #0f766e;
    --c-border: #e2e8f0;
    --c-line: #eef2f6;
    --c-surface: #ffffff;
    --c-sunken: #f8fafc;

    position: fixed;
    top: 0;
    right: 0;
    bottom: 0;
    z-index: 950;
    max-width: 100vw;
    display: flex;
    flex-direction: column;
    background: var(--c-surface);
    border-left: 1px solid var(--c-border);
    box-shadow: -12px 0 40px -12px rgba(15, 23, 42, 0.18);
    color: var(--c-text);
    font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
    font-size: 0.8125rem;
    line-height: 1.45;
    outline: none;
}

.pd-drawer--resizing { transition: none; }

.pd-resize {
    position: absolute;
    top: 0;
    bottom: 0;
    left: -4px;
    width: 8px;
    cursor: col-resize;
    z-index: 2;
    touch-action: none;
}

.pd-resize::after {
    content: '';
    position: absolute;
    top: 0;
    bottom: 0;
    left: 3px;
    width: 2px;
    background: transparent;
    transition: background 0.15s;
}

.pd-resize:hover::after,
.pd-drawer--resizing .pd-resize::after { background: var(--c-accent); }

/* ============================================================
   TOP BAR
============================================================ */
.pd-bar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem;
    height: 48px;
    padding: 0 0.6rem 0 1.1rem;
    border-bottom: 1px solid var(--c-border);
    flex-shrink: 0;
}

.pd-bar__crumb {
    display: flex;
    align-items: center;
    gap: 0.6rem;
    min-width: 0;
}

.pd-type {
    display: inline-flex;
    align-items: center;
    gap: 0.3rem;
    padding: 0.15rem 0.5rem;
    border-radius: 6px;
    font-size: 0.68rem;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.06em;
    white-space: nowrap;
}

.pd-type--ready { background: #ccfbf1; color: #0f766e; }
.pd-type--recipe { background: #ede9fe; color: #6d28d9; }

.pd-bar__sku {
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-size: 0.75rem;
    font-weight: 600;
    color: var(--c-muted);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
}

.pd-bar__actions {
    display: flex;
    align-items: center;
    gap: 0.1rem;
}

.pd-bar__divider {
    width: 1px;
    height: 18px;
    margin: 0 0.3rem;
    background: var(--c-border);
}

.pd-icon {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 30px;
    height: 30px;
    border-radius: 7px;
    border: none;
    background: transparent;
    color: var(--c-muted);
    cursor: pointer;
    transition: background 0.12s, color 0.12s;
}

.pd-icon:hover:not(:disabled) { background: #f1f5f9; color: var(--c-text); }
.pd-icon:disabled { opacity: 0.35; cursor: default; }
.pd-icon--danger:hover:not(:disabled) { background: #fef2f2; color: #dc2626; }
.pd-icon:focus-visible { outline: 2px solid var(--c-accent); outline-offset: 1px; }

/* ============================================================
   BODY
============================================================ */
.pd-body {
    flex: 1;
    overflow-y: auto;
    overscroll-behavior: contain;
    padding-bottom: 1.5rem;
}

.pd-title {
    padding: 0.95rem 1.1rem 0.85rem;
    border-bottom: 1px solid var(--c-line);
}

.pd-title h2 {
    margin: 0 0 0 0;
    font-size: 1.05rem;
    font-weight: 700;
    letter-spacing: -0.015em;
    line-height: 1.3;
    color: var(--c-text);
    word-break: break-word;
}

.pd-title__meta {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 0.6rem;
    margin-top: 0.35rem;
    color: var(--c-muted);
    font-size: 0.75rem;
}

.pd-sep { margin: 0 0.3rem; color: var(--c-faint); }

.pd-status {
    display: inline-flex;
    align-items: center;
    gap: 0.35rem;
    font-weight: 600;
}

.pd-status__dot {
    width: 7px;
    height: 7px;
    border-radius: 50%;
    background: currentColor;
}

.pd-status--toggle {
    padding: 0.12rem 0.45rem;
    margin-left: -0.45rem;
    border: 1px solid transparent;
    border-radius: 999px;
    background: transparent;
    font: inherit;
    font-weight: 600;
    cursor: pointer;
    transition: background 0.12s, border-color 0.12s;
}

.pd-status--toggle:hover:not(:disabled) { background: #f1f5f9; border-color: var(--c-border); }
.pd-status--toggle:focus-visible { outline: 2px solid var(--c-accent); outline-offset: 1px; }
.pd-status-error { margin: 0.35rem 0 0; font-size: 0.72rem; }

.pd-spin { animation: pd-spin 0.8s linear infinite; }
@keyframes pd-spin { to { transform: rotate(360deg); } }

.pd-status--on { color: var(--c-accent-dark); }
.pd-status--off { color: var(--c-faint); }

/* KPI strip */
.pd-kpis {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(110px, 1fr));
    border-bottom: 1px solid var(--c-line);
}

.pd-kpi {
    display: flex;
    flex-direction: column;
    gap: 0.1rem;
    padding: 0.7rem 1.1rem;
    border-left: 1px solid var(--c-line);
    min-width: 0;
}

.pd-kpi:first-child { border-left: none; }

.pd-kpi__label,
.pd-field dt,
.pd-table th {
    font-size: 0.65rem;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.07em;
    color: var(--c-faint);
}

.pd-kpi__value {
    font-size: 1rem;
    font-weight: 700;
    letter-spacing: -0.01em;
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    min-height: 1.4rem;
    display: flex;
    align-items: center;
}

.pd-kpi__sub {
    font-size: 0.7rem;
    color: var(--c-muted);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
}

.pd-tone--good { color: #047857; }
.pd-tone--warn { color: #b45309; }
.pd-tone--bad { color: #be123c; }

/* Sections */
.pd-section { border-bottom: 1px solid var(--c-line); }

.pd-section__head {
    display: flex;
    align-items: center;
    gap: 0.4rem;
    width: 100%;
    padding: 0.7rem 1.1rem 0.7rem 0.8rem;
    border: none;
    background: transparent;
    font-family: inherit;
    font-size: 0.8125rem;
    font-weight: 700;
    color: var(--c-text);
    text-align: left;
    cursor: pointer;
}

.pd-section__head:hover { background: var(--c-sunken); }
.pd-section__head:focus-visible { outline: 2px solid var(--c-accent); outline-offset: -2px; }

.pd-chev { color: var(--c-faint); transition: transform 0.15s; flex-shrink: 0; }
.pd-chev--closed { transform: rotate(-90deg); }

.pd-count {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-width: 1.15rem;
    height: 1.15rem;
    padding: 0 0.3rem;
    border-radius: 5px;
    background: #f1f5f9;
    color: var(--c-muted);
    font-size: 0.66rem;
    font-weight: 700;
    font-variant-numeric: tabular-nums;
}

.pd-section__aside {
    margin-left: auto;
    font-size: 0.75rem;
    font-weight: 600;
    color: var(--c-muted);
    font-variant-numeric: tabular-nums;
}

.pd-section__body { padding: 0 1.1rem 0.9rem; }

/* Field grid */
.pd-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(180px, 1fr));
    gap: 0.7rem 1.25rem;
    margin: 0;
}

.pd-field { min-width: 0; }

.pd-field dd {
    margin: 0.1rem 0 0;
    font-weight: 500;
    color: var(--c-text);
    overflow-wrap: anywhere;
}

.pd-empty { color: var(--c-faint) !important; font-weight: 400 !important; }
.pd-static { padding: 0.15rem 0; min-height: 1.75rem; box-sizing: border-box; }
.pd-field dt .pd-hint { margin-left: 0.25rem; text-transform: none; letter-spacing: 0; font-weight: 500; }

.pd-help { margin: 0 0 0.35rem; font-size: 0.72rem; color: var(--c-faint); }

.pd-col-price { min-width: 7.5rem; }
.pd-col-qty { min-width: 6.5rem; }
.pd-table th.pd-col-sold,
.pd-table td.pd-col-sold { width: 1%; text-align: center; padding-left: 0.75rem; }

/* Recipe line add/remove */
.pd-table th.pd-col-act,
.pd-table td.pd-col-act { width: 1.75rem; padding-left: 0.25rem; text-align: right; }

.pd-row-remove {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 22px;
    height: 22px;
    padding: 0;
    border: none;
    border-radius: 5px;
    background: transparent;
    color: var(--c-faint);
    cursor: pointer;
    opacity: 0;
    transition: opacity 0.12s, background 0.12s, color 0.12s;
}

.pd-table tr:hover .pd-row-remove,
.pd-row-remove:focus-visible,
.pd-draft .pd-row-remove { opacity: 1; }
.pd-row-remove:hover:not(:disabled) { background: #fef2f2; color: #dc2626; }
.pd-row-remove:disabled { cursor: not-allowed; }
.pd-table tr:hover .pd-row-remove:disabled { opacity: 0.35; }
.pd-row-remove:focus-visible { outline: 2px solid var(--c-accent); outline-offset: 1px; }
.pd-row-spin { color: var(--c-accent); vertical-align: middle; }
.pd-row--busy td { opacity: 0.5; }

.pd-draft td { border-bottom: none; padding-top: 0.5rem; }
.pd-draft__select { min-width: 9rem; }
.pd-draft__select :deep(.ss-control) { min-height: 1.85rem; padding: 0.2rem 0.5rem; font-size: 0.8125rem; border-radius: 6px; }
.pd-draft__select :deep(.ss-search) { min-height: 1.85rem; padding: 0.2rem 0.5rem; font-size: 0.8125rem; border-radius: 6px; }

.pd-draft__qty {
    display: inline-flex;
    align-items: center;
    justify-content: flex-end;
    gap: 0.25rem;
}

.pd-draft__qty input {
    width: 4.5rem;
    min-height: 1.85rem;
    padding: 0.2rem 0.45rem;
    border: 1px solid var(--c-border);
    border-radius: 6px;
    font: inherit;
    text-align: right;
    font-variant-numeric: tabular-nums;
    color: var(--c-text);
    background: #fff;
    -moz-appearance: textfield;
}

.pd-draft__qty input::-webkit-outer-spin-button,
.pd-draft__qty input::-webkit-inner-spin-button { -webkit-appearance: none; margin: 0; }
.pd-draft__qty input:focus { outline: none; border-color: var(--c-accent); box-shadow: 0 0 0 3px rgba(13, 148, 136, 0.12); }

.pd-draft-foot td {
    padding-top: 0.35rem !important;
    padding-bottom: 0.55rem !important;
    border-bottom: 1px solid var(--c-line) !important;
}

.pd-draft-foot td {
    text-align: right;
}

.pd-draft-foot .pd-inline-error,
.pd-help-inline {
    float: left;
    padding-top: 0.25rem;
    font-size: 0.72rem;
}

.pd-help-inline { color: var(--c-faint); }

.pd-btn {
    display: inline-flex;
    align-items: center;
    gap: 0.3rem;
    padding: 0.28rem 0.75rem;
    border-radius: 6px;
    border: 1px solid transparent;
    font: inherit;
    font-size: 0.75rem;
    font-weight: 600;
    cursor: pointer;
}

.pd-btn--primary { background: var(--c-accent); color: #fff; }
.pd-btn--primary:hover:not(:disabled) { background: var(--c-accent-dark); }
.pd-btn:disabled { opacity: 0.6; cursor: progress; }

.pd-addline {
    display: inline-flex;
    align-items: center;
    gap: 0.3rem;
    margin-top: 0.4rem;
    margin-left: -0.4rem;
    padding: 0.25rem 0.45rem;
    border: none;
    border-radius: 6px;
    background: transparent;
    font: inherit;
    font-size: 0.78rem;
    font-weight: 600;
    color: var(--c-accent-dark);
    cursor: pointer;
}

.pd-addline:hover { background: rgba(13, 148, 136, 0.08); }
.pd-table .pd-addline-row td { padding: 0.25rem 0 0.35rem; }
.pd-table .pd-addline-row .pd-addline { margin-top: 0; }
.pd-addline:focus-visible { outline: 2px solid var(--c-accent); outline-offset: 1px; }

.pd-action-error { margin: 0 0 0.4rem; font-size: 0.75rem; }

.visually-hidden {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip: rect(0 0 0 0);
    white-space: nowrap;
}

.pd-switch {
    position: relative;
    display: inline-flex;
    width: 28px;
    height: 16px;
    padding: 0;
    border: none;
    border-radius: 999px;
    background: #cbd5e1;
    cursor: pointer;
    vertical-align: middle;
    transition: background 0.15s;
}

.pd-switch > span {
    position: absolute;
    top: 2px;
    left: 2px;
    width: 12px;
    height: 12px;
    border-radius: 50%;
    background: #fff;
    box-shadow: 0 1px 2px rgba(15, 23, 42, 0.25);
    transition: transform 0.15s;
}

.pd-switch--on { background: var(--c-accent); }
.pd-switch--on > span { transform: translateX(12px); }
.pd-switch:disabled { opacity: 0.6; cursor: progress; }
.pd-switch:focus-visible { outline: 2px solid var(--c-accent); outline-offset: 2px; }
.pd-switch--locked { opacity: 0.45; cursor: default; }
.pd-mono { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 0.78rem; }

.pd-hint {
    margin-left: 0.35rem;
    font-size: 0.7rem;
    font-weight: 500;
    color: var(--c-faint);
}

/* Tables */
.pd-table {
    width: 100%;
    border-collapse: collapse;
    font-variant-numeric: tabular-nums;
}

.pd-table th {
    padding: 0.35rem 0.5rem;
    text-align: left;
    border-bottom: 1px solid var(--c-border);
    white-space: nowrap;
}

.pd-table td {
    padding: 0.42rem 0.5rem;
    border-bottom: 1px solid var(--c-line);
    vertical-align: middle;
}

.pd-table th:first-child,
.pd-table td:first-child { padding-left: 0; }
.pd-table th:last-child,
.pd-table td:last-child { padding-right: 0; }

.pd-table tbody tr:last-child td { border-bottom: none; }

.pd-table tfoot td {
    padding-top: 0.5rem;
    border-top: 1px solid var(--c-border);
    border-bottom: none;
    font-weight: 700;
}

.pd-table .num { text-align: right; white-space: nowrap; }

.pd-row--off td { color: var(--c-faint); }

.pd-strong { font-weight: 600; }
.pd-muted { color: var(--c-muted); }
.pd-unit { color: var(--c-faint); font-size: 0.72rem; }

.pd-tag {
    display: inline-flex;
    align-items: center;
    margin-left: 0.35rem;
    padding: 0.02rem 0.4rem;
    border-radius: 999px;
    font-size: 0.64rem;
    font-weight: 700;
    letter-spacing: 0.02em;
    white-space: nowrap;
    vertical-align: 1px;
}

.pd-table td > .pd-tag:first-child { margin-left: 0; }
.pd-tag--muted { background: #f1f5f9; color: var(--c-muted); }
.pd-tag--accent { background: rgba(13, 148, 136, 0.1); color: var(--c-accent-dark); }
.pd-tag--warn { background: #fef3c7; color: #b45309; }
.pd-tag--bad { background: #fee2e2; color: #b91c1c; }

/* Activity */
.pd-activity {
    list-style: none;
    margin: 0;
    padding: 0;
}

.pd-activity li {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr) auto 4.5rem;
    align-items: center;
    gap: 0.6rem;
    padding: 0.4rem 0;
    border-bottom: 1px solid var(--c-line);
}

.pd-activity li:last-child { border-bottom: none; }

.pd-activity__who {
    color: var(--c-muted);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
}

.pd-activity__when {
    color: var(--c-faint);
    font-size: 0.72rem;
    white-space: nowrap;
}

.pd-activity__qty {
    text-align: right;
    font-weight: 700;
    font-variant-numeric: tabular-nums;
}

.pd-move {
    display: inline-flex;
    padding: 0.08rem 0.45rem;
    border-radius: 5px;
    font-size: 0.66rem;
    font-weight: 700;
    white-space: nowrap;
}

.pd-move--sale { background: #dbeafe; color: #1d4ed8; }
.pd-move--in { background: #dcfce7; color: #15803d; }
.pd-move--transfer { background: #e0e7ff; color: #4338ca; }
.pd-move--waste { background: #fee2e2; color: #b91c1c; }
.pd-move--void { background: #fef3c7; color: #b45309; }
.pd-move--default { background: #f1f5f9; color: #475569; }

/* States */
.pd-placeholder {
    margin: 0;
    color: var(--c-faint);
    font-style: italic;
}

.pd-callout {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    padding: 0.55rem 0.7rem;
    border-radius: 8px;
    font-size: 0.78rem;
}

.pd-callout--warn { background: #fffbeb; color: #92400e; border: 1px solid #fde68a; }
.pd-callout--bad { margin-bottom: 0.5rem; background: #fef2f2; color: #991b1b; border: 1px solid #fecaca; }

.pd-error {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    margin: 0.9rem 1.1rem 0;
    padding: 0.6rem 0.75rem;
    border-radius: 8px;
    background: #fef2f2;
    border: 1px solid #fecaca;
    color: #b91c1c;
}

.pd-inline-error { color: #b91c1c; }

.pd-link {
    margin-left: auto;
    padding: 0;
    border: none;
    background: none;
    font: inherit;
    font-weight: 600;
    color: var(--c-accent-dark);
    cursor: pointer;
    text-decoration: none;
    white-space: nowrap;
}

.pd-link:hover { text-decoration: underline; }
.pd-link--block { display: inline-block; margin-top: 0.5rem; font-size: 0.75rem; }

.pd-skel-rows { display: flex; flex-direction: column; gap: 0.5rem; }

.pd-skel {
    display: block;
    height: 0.8rem;
    width: 100%;
    border-radius: 4px;
    background: linear-gradient(90deg, #f1f5f9 0%, #e2e8f0 50%, #f1f5f9 100%);
    background-size: 200% 100%;
    animation: pd-shimmer 1.2s ease-in-out infinite;
}

.pd-skel--sm { width: 3.5rem; height: 0.9rem; }

@keyframes pd-shimmer {
    from { background-position: 200% 0; }
    to { background-position: -200% 0; }
}

/* ============================================================
   TRANSITIONS
============================================================ */
.pd-slide-enter-active,
.pd-slide-leave-active { transition: transform 0.22s cubic-bezier(0.32, 0.72, 0, 1); }
.pd-slide-enter-from,
.pd-slide-leave-to { transform: translateX(100%); }

.pd-backdrop-enter-active,
.pd-backdrop-leave-active { transition: opacity 0.2s; }
.pd-backdrop-enter-from,
.pd-backdrop-leave-to { opacity: 0; }

@media (prefers-reduced-motion: reduce) {
    .pd-slide-enter-active,
    .pd-slide-leave-active,
    .pd-backdrop-enter-active,
    .pd-backdrop-leave-active { transition: none; }
}

/* ============================================================
   MOBILE: full-width sheet, no resize
============================================================ */
@media (max-width: 640px) {
    .pd-drawer { width: 100vw !important; border-left: none; }
    .pd-resize { display: none; }
    .pd-kpis { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    .pd-kpi:nth-child(3) { border-left: none; }
    .pd-kpi:nth-child(n + 3) { border-top: 1px solid var(--c-line); }
    .pd-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
</style>
