// Unit costs (cost per g, ml, piece) are stored with 4 decimal places, and
// per-gram costs are often fractions of a centavo, so they show 2 to 4
// decimals with trailing zeros trimmed: 25 → 25.00, 0.085 → 0.085.
// Totals and prices keep the currency's normal 2 decimals.
export const formatUnitCost = (value: number | string | null | undefined, currency = 'USD') => {
    const amount = Number(value) || 0;
    const options: Intl.NumberFormatOptions = {
        style: 'currency',
        currency,
        minimumFractionDigits: 2,
        maximumFractionDigits: 4,
    };
    try {
        return new Intl.NumberFormat(undefined, options).format(amount);
    } catch {
        return new Intl.NumberFormat(undefined, { ...options, currency: 'USD' }).format(amount);
    }
};
