import { calculateQuoteTotals, type BusinessProfile, type Quote } from './cotizaFacil';

const currency = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' });
const pageHeight = 842;
const pageWidth = 595;
const left = 48;
const right = 547;
const windows1252 = new Map<number, number>([
    [0x20ac, 0x80], [0x201a, 0x82], [0x192, 0x83], [0x201e, 0x84], [0x2026, 0x85],
    [0x2020, 0x86], [0x2021, 0x87], [0x2c6, 0x88], [0x2030, 0x89], [0x160, 0x8a],
    [0x2039, 0x8b], [0x152, 0x8c], [0x17d, 0x8e], [0x2018, 0x91], [0x2019, 0x92],
    [0x201c, 0x93], [0x201d, 0x94], [0x2022, 0x95], [0x2013, 0x96], [0x2014, 0x97],
    [0x2dc, 0x98], [0x2122, 0x99], [0x161, 0x9a], [0x203a, 0x9b], [0x153, 0x9c],
    [0x17e, 0x9e], [0x178, 0x9f],
]);

function pdfString(text: string): string {
    let escaped = '';
    for (const char of text) {
        const code = char.codePointAt(0) ?? 0x3f;
        const byte = code <= 0xff ? code : windows1252.get(code) ?? 0x3f;
        if (byte > 0x7e || byte < 0x20) {
            escaped += `\\${byte.toString(8).padStart(3, '0')}`;
        } else if (char === '\\' || char === '(' || char === ')') {
            escaped += `\\${char}`;
        } else {
            escaped += char;
        }
    }
    return escaped;
}

function wrapText(text: string, maxLength: number): string[] {
    const lines: string[] = [];
    for (const paragraph of text.split('\n')) {
        let line = '';
        for (const word of paragraph.split(/\s+/)) {
            if (!word) continue;
            if (line && `${line} ${word}`.length > maxLength) {
                lines.push(line);
                line = word;
            } else {
                line = line ? `${line} ${word}` : word;
            }
        }
        lines.push(line);
    }
    return lines;
}

export function createQuotePdf(quote: Quote, profile: BusinessProfile): Blob {
    const pageContents: string[] = [];
    let content = '';
    let y = pageHeight - 55;
    const startPage = () => {
        content = '';
        y = pageHeight - 55;
    };
    const finishPage = () => pageContents.push(content);
    startPage();

    const addText = (text: string, options: { bold?: boolean; size?: number; indent?: number } = {}) => {
        const size = options.size ?? 10;
        const indent = options.indent ?? 0;
        const maxLength = Math.max(24, Math.floor((right - left - indent) / (size * 0.53)));
        const lines = wrapText(text, maxLength);
        for (const line of lines) {
            if (y < 55) {
                finishPage();
                startPage();
            }
            const font = options.bold ? 'F2' : 'F1';
            content += `BT /${font} ${size} Tf ${left + indent} ${y} Td (${pdfString(line)}) Tj ET\n`;
            y -= size * 1.65;
        }
    };

    content += '0 0.41 0.30 rg\n';
    addText(profile.businessName || profile.ownerName || 'Cotiza Fácil', { bold: true, size: 20 });
    content += '0 0 0 rg\n';
    if (profile.ownerName && profile.businessName) addText(profile.ownerName);
    if (profile.phone || profile.email) addText([profile.phone, profile.email].filter(Boolean).join(' · '), { size: 9 });
    y -= 14;
    content += `0 0.52 0.37 RG 1.5 w ${left} ${y} m ${right} ${y} l S\n0 0 0 rg\n`;
    y -= 28;

    addText(quote.title || 'Cotización', { bold: true, size: 17 });
    addText(`Folio: ${quote.number}`);
    addText(`Fecha: ${new Date(quote.createdAt).toLocaleDateString('es-MX')}`);
    addText(`Cliente: ${quote.clientName}`);
    y -= 15;
    addText('Conceptos', { bold: true, size: 12 });
    quote.items.forEach((item, index) => {
        addText(`${index + 1}. ${item.description}`);
        addText(`${item.quantity} x ${currency.format(item.unitPrice)} = ${currency.format(item.quantity * item.unitPrice)}`, { size: 9, indent: 14 });
        y -= 4;
    });

    y -= 10;
    const totals = calculateQuoteTotals(quote.items, quote.discountPercent, quote.taxPercent);
    addText(`Subtotal: ${currency.format(totals.subtotal)}`, { indent: 220 });
    addText(`Descuento (${quote.discountPercent}%): -${currency.format(totals.discount)}`, { indent: 220 });
    addText(`Impuesto (${quote.taxPercent}%): ${currency.format(totals.tax)}`, { indent: 220 });
    addText(`TOTAL: ${currency.format(totals.total)}`, { bold: true, size: 13, indent: 220 });

    if (quote.notes) {
        y -= 12;
        addText('Notas', { bold: true, size: 12 });
        addText(quote.notes);
    }
    y -= 16;
    addText('Gracias por considerar nuestro servicio.', { size: 9 });
    finishPage();

    const objects: string[] = [
        '<< /Type /Catalog /Pages 2 0 R >>',
        `<< /Type /Pages /Kids [${pageContents.map((_, index) => `${5 + index * 2} 0 R`).join(' ')}] /Count ${pageContents.length} >>`,
        '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
        '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>',
    ];
    pageContents.forEach((page, index) => {
        const pageObject = 5 + index * 2;
        const streamObject = pageObject + 1;
        objects.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageWidth} ${pageHeight}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${streamObject} 0 R >>`);
        objects.push(`<< /Length ${page.length} >>\nstream\n${page}endstream`);
    });

    let document = '%PDF-1.4\n';
    const offsets = [0];
    objects.forEach((object, index) => {
        offsets.push(document.length);
        document += `${index + 1} 0 obj\n${object}\nendobj\n`;
    });
    const xrefOffset = document.length;
    document += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
    offsets.slice(1).forEach(offset => {
        document += `${String(offset).padStart(10, '0')} 00000 n \n`;
    });
    document += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;
    return new Blob([document], { type: 'application/pdf' });
}
