import assert from 'node:assert/strict';
import test from 'node:test';
import { calculateQuoteTotals } from '../src/lib/cotizaFacil';

test('calculates subtotal, percentage discount, tax on discounted amount, and total', () => {
    const totals = calculateQuoteTotals([
        { id: 'one', description: 'Pintura', quantity: 2, unitPrice: 100 },
        { id: 'two', description: 'Material', quantity: 1, unitPrice: 50 },
    ], 10, 16);

    assert.deepEqual(totals, {
        subtotal: 250,
        discount: 25,
        taxableAmount: 225,
        tax: 36,
        total: 261,
    });
});

test('rounds each monetary step to cents and supports a zero-rated quote', () => {
    const totals = calculateQuoteTotals([
        { id: 'one', description: 'Servicio', quantity: 3, unitPrice: 0.335 },
    ], 0, 0);

    assert.deepEqual(totals, {
        subtotal: 1.01,
        discount: 0,
        taxableAmount: 1.01,
        tax: 0,
        total: 1.01,
    });
});
