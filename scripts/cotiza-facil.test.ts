import assert from 'node:assert/strict';
import test from 'node:test';
import { calculateQuoteTotals, parseCotizaFacilBackup } from '../src/lib/cotizaFacil';
import { createQuotePdf } from '../src/lib/quotePdf';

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

test('parses a supported backup and migrates an older backup without a format version', () => {
    const backup = {
        profile: {
            id: 'business-profile',
            businessName: 'Mi negocio',
            ownerName: 'Ana',
            phone: '',
            email: '',
        },
        clients: [{
            id: 'client-1',
            name: 'Cliente',
            phone: '5551234567',
            email: '',
            createdAt: '2026-12-10T12:00:00.000Z',
        }],
        quotes: [{
            id: 'quote-1',
            number: 'CF-20261210-1234',
            title: 'Servicio',
            clientId: 'client-1',
            clientName: 'Cliente',
            items: [{ id: 'item-1', description: 'Trabajo', quantity: 2, unitPrice: 100 }],
            discountPercent: 10,
            taxPercent: 16,
            status: 'draft',
            notes: '',
            createdAt: '2026-12-10T12:00:00.000Z',
            updatedAt: '2026-12-10T12:00:00.000Z',
        }],
    };

    assert.deepEqual(parseCotizaFacilBackup(JSON.stringify(backup)), {
        formatVersion: 1,
        ...backup,
    });
});

test('rejects malformed or duplicate-record backups before restoring them', () => {
    const invalidJson = '{not json';
    const invalidBackup = JSON.stringify({
        formatVersion: 2,
        profile: { id: 'business-profile', businessName: '', ownerName: '', phone: '', email: '' },
        clients: [],
        quotes: [],
    });
    const duplicateClients = JSON.stringify({
        profile: { id: 'business-profile', businessName: '', ownerName: '', phone: '', email: '' },
        clients: [
            { id: 'same', name: 'A', phone: '', email: '', createdAt: '2026-12-10T12:00:00.000Z' },
            { id: 'same', name: 'B', phone: '', email: '', createdAt: '2026-12-10T12:00:00.000Z' },
        ],
        quotes: [],
    });

    assert.throws(() => parseCotizaFacilBackup(invalidJson), /JSON válido/);
    assert.throws(() => parseCotizaFacilBackup(invalidBackup), /respaldo válido/);
    assert.throws(() => parseCotizaFacilBackup(duplicateClients), /identificadores duplicados/);
});

test('generates a valid PDF containing the quote and totals', async () => {
    const pdf = createQuotePdf({
        id: 'quote-1',
        number: 'CF-20261210-1234',
        title: 'Pintura de fachada',
        clientId: 'client-1',
        clientName: 'Cliente',
        items: [{ id: 'item-1', description: 'Pintura y mano de obra', quantity: 2, unitPrice: 100 }],
        discountPercent: 10,
        taxPercent: 16,
        status: 'draft',
        notes: 'Vigencia de 15 días',
        createdAt: '2026-12-10T12:00:00.000Z',
        updatedAt: '2026-12-10T12:00:00.000Z',
    }, {
        id: 'business-profile',
        businessName: 'Mi negocio',
        ownerName: 'Ana',
        phone: '',
        email: '',
    });
    const content = await pdf.text();
    const startXref = Number(content.match(/startxref\n(\d+)/)?.[1]);

    assert.equal(pdf.type, 'application/pdf');
    assert.ok(content.startsWith('%PDF-1.4'));
    assert.ok(content.includes('CF-20261210-1234'));
    assert.ok(content.includes('Pintura de fachada'));
    assert.ok(content.includes('208.80'));
    assert.equal(content.slice(startXref, startXref + 4), 'xref');
    assert.ok(content.endsWith('%%EOF'));
});
