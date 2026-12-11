'use client';

import {
    ArrowDownToLine,
    ArrowLeft,
    Check,
    CircleDollarSign,
    Copy,
    FilePlus2,
    FileText,
    House,
    LoaderCircle,
    Mail,
    Pencil,
    Plus,
    Printer,
    Share2,
    Trash2,
    Upload,
    Users,
    UserRound,
    WifiOff,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import {
    calculateQuoteTotals,
    cotizaFacilStore,
    parseCotizaFacilBackup,
    type BusinessProfile,
    type Quote,
    type QuoteClient,
    type QuoteItem,
    type QuoteStatus,
} from '@/lib/cotizaFacil';
import { createQuotePdf } from '@/lib/quotePdf';
import styles from './CotizaFacilApp.module.css';

type View = 'home' | 'quotes' | 'clients' | 'profile' | 'editor';
type InstallPromptEvent = Event & {
    prompt: () => Promise<void>;
    userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
};
type DraftItem = { id: string; description: string; quantity: string; unitPrice: string };
type QuoteDraft = {
    id?: string;
    number?: string;
    clientId: string;
    title: string;
    discountPercent: string;
    taxPercent: string;
    notes: string;
    status: QuoteStatus;
    items: DraftItem[];
    createdAt?: string;
};

const EMPTY_PROFILE: BusinessProfile = {
    id: 'business-profile',
    businessName: '',
    ownerName: '',
    phone: '',
    email: '',
};
const STATUS_LABELS: Record<QuoteStatus, string> = {
    draft: 'Borrador',
    sent: 'Enviada',
    accepted: 'Aceptada',
    rejected: 'Rechazada',
    expired: 'Vencida',
};
const CURRENCY = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' });
const MAX_BACKUP_FILE_SIZE = 10 * 1024 * 1024;
const AUTO_BACKUP_KEY = 'cotiza-facil-auto-backup';
const DOWNLOADED_QUOTES_KEY = 'cotiza-facil-downloaded-quotes';
const AUTO_BACKUP_HOUR = 4;

function subscribeToConnection(onChange: () => void): () => void {
    window.addEventListener('online', onChange);
    window.addEventListener('offline', onChange);
    return () => {
        window.removeEventListener('online', onChange);
        window.removeEventListener('offline', onChange);
    };
}

function getConnectionState(): boolean {
    return navigator.onLine;
}

function subscribeToStandalone(onChange: () => void): () => void {
    const query = window.matchMedia('(display-mode: standalone)');
    query.addEventListener('change', onChange);
    return () => query.removeEventListener('change', onChange);
}

function getStandaloneState(): boolean {
    return window.matchMedia('(display-mode: standalone)').matches ||
        ('standalone' in navigator && Boolean(navigator.standalone));
}

function money(value: number): string {
    return CURRENCY.format(value);
}

function newId(): string {
    return globalThis.crypto.randomUUID();
}

function makeQuoteNumber(): string {
    const date = new Date();
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `CF-${year}${month}${day}-${Math.floor(1000 + Math.random() * 9000)}`;
}

function blankDraft(clientId = ''): QuoteDraft {
    return {
        clientId,
        title: '',
        discountPercent: '0',
        taxPercent: '0',
        notes: '',
        status: 'draft',
        items: [{ id: newId(), description: '', quantity: '1', unitPrice: '' }],
    };
}

function draftFromQuote(quote: Quote): QuoteDraft {
    return {
        id: quote.id,
        number: quote.number,
        clientId: quote.clientId,
        title: quote.title,
        discountPercent: String(quote.discountPercent),
        taxPercent: String(quote.taxPercent),
        notes: quote.notes,
        status: quote.status,
        createdAt: quote.createdAt,
        items: quote.items.map(item => ({
            id: item.id,
            description: item.description,
            quantity: String(item.quantity),
            unitPrice: String(item.unitPrice),
        })),
    };
}

function quoteMessage(quote: Quote, profile: BusinessProfile): string {
    const total = calculateQuoteTotals(quote.items, quote.discountPercent, quote.taxPercent).total;
    const business = profile.businessName.trim() || profile.ownerName.trim() || 'Mi negocio';
    return `Hola ${quote.clientName}, te comparto la cotización ${quote.number} de ${business}: ${quote.title}. Total: ${money(total)}.`;
}

function whatsappPhone(phone: string): string {
    const digits = phone.replace(/\D/g, '');
    return digits.length === 10 ? `52${digits}` : digits;
}

function dateKey(date: Date): string {
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function createBackupPayload(profile: BusinessProfile, clients: QuoteClient[], quotes: Quote[]): string {
    return JSON.stringify({
        formatVersion: 1,
        exportedAt: new Date().toISOString(),
        profile,
        clients,
        quotes,
    }, null, 2);
}

function downloadFile(file: File): void {
    const url = URL.createObjectURL(file);
    const link = document.createElement('a');
    link.href = url;
    link.download = file.name;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function canShareFiles(files: File[]): boolean {
    return typeof navigator.share === 'function' &&
        typeof navigator.canShare === 'function' &&
        navigator.canShare({ files });
}

function QuoteCard({
    quote,
    onEdit,
    onDuplicate,
    onDelete,
    onShare,
    onDownloadPdf,
    pdfDownloaded,
}: {
    quote: Quote;
    onEdit: (quote: Quote) => void;
    onDuplicate: (quote: Quote) => void;
    onDelete: (quote: Quote) => void;
    onShare: (quote: Quote) => void;
    onDownloadPdf: (quote: Quote) => void;
    pdfDownloaded: boolean;
}) {
    const total = calculateQuoteTotals(quote.items, quote.discountPercent, quote.taxPercent).total;

    return (
        <article className={styles.quoteCard}>
            <button type="button" className={styles.quoteSummary} onClick={() => onEdit(quote)}>
                <span className={styles.quoteIcon}><FileText size={19} aria-hidden="true" /></span>
                <span className={styles.quoteSummaryText}>
                    <strong>{quote.title || 'Cotización sin título'}</strong>
                    <span>{quote.clientName} · {quote.number}</span>
                    <span className={`${styles.status} ${styles[`status_${quote.status}`]}`}>{STATUS_LABELS[quote.status]}</span>
                </span>
                <strong className={styles.quoteAmount}>{money(total)}</strong>
            </button>
            <div className={styles.quoteActions}>
                <button type="button" aria-label={`Editar ${quote.title}`} onClick={() => onEdit(quote)}><Pencil size={17} />Editar</button>
                <button
                    type="button"
                    aria-label={`Compartir ${quote.title} por WhatsApp`}
                    disabled={!pdfDownloaded}
                    title={pdfDownloaded ? 'Abrir WhatsApp' : 'Primero descarga el PDF'}
                    onClick={() => onShare(quote)}
                ><Share2 size={17} />WhatsApp</button>
                <button type="button" aria-label={`Descargar PDF de ${quote.title}`} onClick={() => onDownloadPdf(quote)}><Printer size={17} />PDF</button>
                <button type="button" aria-label={`Duplicar ${quote.title}`} onClick={() => onDuplicate(quote)}><Copy size={17} />Duplicar</button>
                <button type="button" className={styles.deleteAction} aria-label={`Eliminar ${quote.title}`} onClick={() => onDelete(quote)}><Trash2 size={17} />Eliminar</button>
            </div>
            <div className={styles.shareGuide}>
                <strong>Cómo compartir por WhatsApp</strong>
                <span>1. Pulsa PDF para descargar la cotización.</span>
                <span>2. Pulsa WhatsApp y adjunta manualmente el PDF descargado.</span>
                <small>{pdfDownloaded ? '✓ WhatsApp habilitado para esta cotización.' : 'WhatsApp se habilitará después de descargar.'}</small>
            </div>
        </article>
    );
}

export default function CotizaFacilApp() {
    const [quotes, setQuotes] = useState<Quote[]>([]);
    const [clients, setClients] = useState<QuoteClient[]>([]);
    const [profile, setProfile] = useState<BusinessProfile>(EMPTY_PROFILE);
    const [view, setView] = useState<View>('home');
    const [draft, setDraft] = useState<QuoteDraft>(() => blankDraft());
    const [clientDraft, setClientDraft] = useState({ name: '', phone: '', email: '' });
    const [editingClientId, setEditingClientId] = useState<string | null>(null);
    const [showClientForm, setShowClientForm] = useState(false);
    const [error, setError] = useState('');
    const [notice, setNotice] = useState('');
    const [loading, setLoading] = useState(true);
    const [busyCount, setBusyCount] = useState(0);
    const [installPrompt, setInstallPrompt] = useState<InstallPromptEvent | null>(null);
    const [autoBackupAt, setAutoBackupAt] = useState('');
    const [downloadedQuoteIds, setDownloadedQuoteIds] = useState<Set<string>>(() => new Set());
    const backupInput = useRef<HTMLInputElement>(null);
    const online = useSyncExternalStore(subscribeToConnection, getConnectionState, () => true);
    const isStandalone = useSyncExternalStore(subscribeToStandalone, getStandaloneState, () => false);

    useEffect(() => {
        let mounted = true;
        const load = async () => {
            try {
                const [savedQuotes, savedClients, savedProfile] = await Promise.all([
                    cotizaFacilStore.getQuotes(),
                    cotizaFacilStore.getClients(),
                    cotizaFacilStore.getProfile(),
                ]);
                if (!mounted) return;
                setQuotes(savedQuotes.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)));
                setClients(savedClients.sort((a, b) => a.name.localeCompare(b.name, 'es')));
                if (savedProfile) setProfile(savedProfile);
            } catch (loadError) {
                if (mounted) setError(loadError instanceof Error ? loadError.message : 'No se pudieron cargar tus datos.');
            } finally {
                if (mounted) setLoading(false);
            }
        };
        void load();

        const restoreDownloadedQuotes = window.setTimeout(() => {
            try {
                const storedDownloadedQuotes: unknown = JSON.parse(localStorage.getItem(DOWNLOADED_QUOTES_KEY) ?? '[]');
                if (mounted && Array.isArray(storedDownloadedQuotes)) {
                    setDownloadedQuoteIds(new Set(storedDownloadedQuotes.filter((id): id is string => typeof id === 'string')));
                }
            } catch {
                localStorage.removeItem(DOWNLOADED_QUOTES_KEY);
            }
        }, 0);

        const saveInstallPrompt = (event: Event) => {
            event.preventDefault();
            setInstallPrompt(event as InstallPromptEvent);
        };
        window.addEventListener('beforeinstallprompt', saveInstallPrompt);

        if ('serviceWorker' in navigator) {
            void navigator.serviceWorker.register('/sw.js', { scope: '/' })
                .catch(registrationError => {
                    if (mounted) setError(registrationError instanceof Error
                        ? `No se pudo preparar el modo instalable: ${registrationError.message}`
                        : 'No se pudo preparar el modo instalable.');
                });
        }

        return () => {
            mounted = false;
            window.clearTimeout(restoreDownloadedQuotes);
            window.removeEventListener('beforeinstallprompt', saveInstallPrompt);
        };
    }, []);

    useEffect(() => {
        if (!notice) return;
        const clearNotice = window.setTimeout(() => setNotice(''), 4500);
        return () => window.clearTimeout(clearNotice);
    }, [notice]);

    useEffect(() => {
        if (loading) return;

        const checkAutoBackup = () => {
            const now = new Date();
            const stored = localStorage.getItem(AUTO_BACKUP_KEY);
            if (stored) {
                try {
                    const parsed: unknown = JSON.parse(stored);
                    if (typeof parsed === 'object' && parsed !== null && 'createdAt' in parsed &&
                        typeof parsed.createdAt === 'string') {
                        setAutoBackupAt(parsed.createdAt);
                        if (dateKey(new Date(parsed.createdAt)) === dateKey(now)) return;
                    }
                } catch {
                    throw new Error('No se pudo leer el respaldo automático guardado.');
                }
            }
            if (now.getHours() < AUTO_BACKUP_HOUR) return;
            const createdAt = now.toISOString();
            localStorage.setItem(AUTO_BACKUP_KEY, JSON.stringify({
                createdAt,
                payload: createBackupPayload(profile, clients, quotes),
            }));
            setAutoBackupAt(createdAt);
        };

        const delayToNextBackup = () => {
            const nextBackup = new Date();
            nextBackup.setHours(AUTO_BACKUP_HOUR, 0, 0, 0);
            if (nextBackup <= new Date()) nextBackup.setDate(nextBackup.getDate() + 1);
            return nextBackup.getTime() - Date.now();
        };

        try {
            checkAutoBackup();
        } catch (backupError) {
            const message = backupError instanceof Error ? backupError.message : 'No se pudo guardar el respaldo automático.';
            window.setTimeout(() => setError(message), 0);
        }
        const timer = window.setTimeout(() => {
            try {
                checkAutoBackup();
            } catch (backupError) {
                setError(backupError instanceof Error ? backupError.message : 'No se pudo guardar el respaldo automático.');
            }
        }, delayToNextBackup());
        return () => window.clearTimeout(timer);
    }, [clients, loading, profile, quotes]);

    const monthQuotes = useMemo(() => {
        const now = new Date();
        return quotes.filter(quote => {
            const date = new Date(quote.createdAt);
            return date.getMonth() === now.getMonth() && date.getFullYear() === now.getFullYear();
        });
    }, [quotes]);
    const monthTotal = monthQuotes.reduce(
        (sum, quote) => sum + calculateQuoteTotals(quote.items, quote.discountPercent, quote.taxPercent).total,
        0,
    );
    const acceptedCount = quotes.filter(quote => quote.status === 'accepted').length;
    const pendingCount = quotes.filter(quote => quote.status === 'draft' || quote.status === 'sent').length;

    async function refreshQuotes() {
        const savedQuotes = await cotizaFacilStore.getQuotes();
        setQuotes(savedQuotes.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)));
    }

    async function withLoader<T>(action: () => Promise<T>): Promise<T> {
        setBusyCount(count => count + 1);
        try {
            return await action();
        } finally {
            setBusyCount(count => Math.max(0, count - 1));
        }
    }

    function openEditor(quote?: Quote) {
        setError('');
        setNotice('');
        setDraft(quote ? draftFromQuote(quote) : blankDraft(clients[0]?.id ?? ''));
        setView('editor');
    }

    function updateDraft<K extends keyof QuoteDraft>(key: K, value: QuoteDraft[K]) {
        setDraft(current => ({ ...current, [key]: value }));
    }

    function updateDraftItem(id: string, key: keyof DraftItem, value: string) {
        setDraft(current => ({
            ...current,
            items: current.items.map(item => item.id === id ? { ...item, [key]: value } : item),
        }));
    }

    async function saveQuote(event: React.FormEvent<HTMLFormElement>) {
        event.preventDefault();
        setError('');
        const client = clients.find(entry => entry.id === draft.clientId);
        const items: QuoteItem[] = draft.items.map(item => ({
            id: item.id,
            description: item.description.trim(),
            quantity: Number(item.quantity),
            unitPrice: Number(item.unitPrice),
        }));
        const discountPercent = Number(draft.discountPercent);
        const taxPercent = Number(draft.taxPercent);
        if (!client) {
            setError('Selecciona un cliente antes de guardar la cotización.');
            return;
        }
        if (items.some(item => !item.description || !Number.isFinite(item.quantity) || item.quantity <= 0 ||
            !Number.isFinite(item.unitPrice) || item.unitPrice < 0)) {
            setError('Revisa los conceptos: agrega una descripción, cantidad válida y precio igual o mayor que cero.');
            return;
        }
        if (![discountPercent, taxPercent].every(value => Number.isFinite(value) && value >= 0 && value <= 100)) {
            setError('El descuento y el impuesto deben estar entre 0 y 100%.');
            return;
        }
        const totals = calculateQuoteTotals(items, discountPercent, taxPercent);
        if (![totals.subtotal, totals.total].every(value => Number.isSafeInteger(Math.round(value * 100)))) {
            setError('El importe de la cotización es demasiado grande. Reduce la cantidad o el precio de los conceptos.');
            return;
        }
        const timestamp = new Date().toISOString();
        const quote: Quote = {
            id: draft.id ?? newId(),
            number: draft.number ?? makeQuoteNumber(),
            title: draft.title.trim() || items[0].description,
            clientId: client.id,
            clientName: client.name,
            items,
            discountPercent,
            taxPercent,
            status: draft.status,
            notes: draft.notes.trim(),
            createdAt: draft.createdAt ?? timestamp,
            updatedAt: timestamp,
        };
        try {
            await cotizaFacilStore.saveQuote(quote);
            await refreshQuotes();
            setView('quotes');
            setNotice('Cotización guardada en este dispositivo.');
        } catch (saveError) {
            setError(saveError instanceof Error ? saveError.message : 'No se pudo guardar la cotización.');
        }
    }

    async function saveClient(event: React.FormEvent<HTMLFormElement>) {
        event.preventDefault();
        setError('');
        const client: QuoteClient = {
            id: editingClientId ?? newId(),
            name: clientDraft.name.trim(),
            phone: clientDraft.phone.trim(),
            email: clientDraft.email.trim(),
            createdAt: clients.find(entry => entry.id === editingClientId)?.createdAt ?? new Date().toISOString(),
        };
        try {
            await cotizaFacilStore.saveClient(client);
            setClients(current => [...current.filter(entry => entry.id !== client.id), client]
                .sort((a, b) => a.name.localeCompare(b.name, 'es')));
            setClientDraft({ name: '', phone: '', email: '' });
            setEditingClientId(null);
            setShowClientForm(false);
            setNotice(editingClientId ? 'Cliente actualizado.' : 'Cliente guardado en este dispositivo.');
        } catch (saveError) {
            setError(saveError instanceof Error ? saveError.message : 'No se pudo guardar el cliente.');
        }
    }

    function editClient(client: QuoteClient) {
        setEditingClientId(client.id);
        setClientDraft({ name: client.name, phone: client.phone, email: client.email });
        setShowClientForm(true);
        setError('');
        setNotice('');
    }

    async function deleteClient(client: QuoteClient) {
        const linkedQuotes = quotes.filter(quote => quote.clientId === client.id).length;
        const detail = linkedQuotes
            ? ` ${linkedQuotes} cotización(es) guardada(s) conservarán los datos del cliente.`
            : '';
        if (!window.confirm(`¿Eliminar a "${client.name}"?${detail}`)) return;
        try {
            await cotizaFacilStore.deleteClient(client.id);
            setClients(current => current.filter(entry => entry.id !== client.id));
            setNotice('Cliente eliminado.');
        } catch (deleteError) {
            setError(deleteError instanceof Error ? deleteError.message : 'No se pudo eliminar el cliente.');
        }
    }

    async function saveProfile(event: React.FormEvent<HTMLFormElement>) {
        event.preventDefault();
        setError('');
        try {
            await cotizaFacilStore.saveProfile(profile);
            setNotice('Datos del negocio guardados en este dispositivo.');
        } catch (saveError) {
            setError(saveError instanceof Error ? saveError.message : 'No se pudo guardar el perfil.');
        }
    }

    async function duplicateQuote(quote: Quote) {
        const copy: Quote = {
            ...quote,
            id: newId(),
            number: makeQuoteNumber(),
            title: `${quote.title} (copia)`,
            status: 'draft',
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
            items: quote.items.map(item => ({ ...item, id: newId() })),
        };
        try {
            await cotizaFacilStore.saveQuote(copy);
            await refreshQuotes();
            setNotice('Copia creada como borrador.');
        } catch (saveError) {
            setError(saveError instanceof Error ? saveError.message : 'No se pudo duplicar la cotización.');
        }
    }

    async function deleteQuote(quote: Quote) {
        if (!window.confirm(`¿Eliminar la cotización "${quote.title}"? Esta acción no se puede deshacer.`)) return;
        try {
            await cotizaFacilStore.deleteQuote(quote.id);
            await refreshQuotes();
            setNotice('Cotización eliminada.');
        } catch (deleteError) {
            setError(deleteError instanceof Error ? deleteError.message : 'No se pudo eliminar la cotización.');
        }
    }

    function exportBackup() {
        const file = new File([createBackupPayload(profile, clients, quotes)], `cotiza-facil-respaldo-${dateKey(new Date())}.json`, {
            type: 'application/json',
        });
        downloadFile(file);
        setNotice('Respaldo descargado. Guárdalo en un lugar seguro.');
    }

    async function shareBackupByEmail() {
        const file = new File([createBackupPayload(profile, clients, quotes)], `cotiza-facil-respaldo-${dateKey(new Date())}.json`, {
            type: 'application/json',
        });
        if (canShareFiles([file])) {
            try {
                await navigator.share({
                    title: 'Respaldo de Cotiza Fácil',
                    text: 'Respaldo de mis cotizaciones, clientes y datos del negocio.',
                    files: [file],
                });
                setNotice('El respaldo se compartió.');
                return;
            } catch (shareError) {
                if (shareError instanceof DOMException && shareError.name === 'AbortError') return;
                setError(shareError instanceof Error ? shareError.message : 'No se pudo compartir el respaldo.');
                return;
            }
        }
        downloadFile(file);
        const subject = encodeURIComponent('Respaldo de Cotiza Fácil');
        const body = encodeURIComponent('Adjunta a este correo el archivo de respaldo que se acaba de descargar.');
        window.location.href = `mailto:?subject=${subject}&body=${body}`;
        setNotice('Adjunta el archivo descargado al correo antes de enviarlo.');
    }

    async function downloadQuotePdf(quote: Quote) {
        try {
            const blob = createQuotePdf(quote, profile);
            downloadFile(new File([blob], `cotizacion-${quote.number}.pdf`, { type: 'application/pdf' }));
            setDownloadedQuoteIds(current => {
                const updated = new Set(current).add(quote.id);
                localStorage.setItem(DOWNLOADED_QUOTES_KEY, JSON.stringify([...updated]));
                return updated;
            });
            setNotice('PDF descargado. Ya puedes abrir WhatsApp y adjuntarlo manualmente.');
        } catch (pdfError) {
            setError(pdfError instanceof Error ? pdfError.message : 'No se pudo generar el PDF.');
        }
    }

    async function shareQuote(quote: Quote) {
        try {
            if (!downloadedQuoteIds.has(quote.id)) {
                setNotice('Primero descarga el PDF para habilitar WhatsApp.');
                return;
            }
            const clientPhone = clients.find(client => client.id === quote.clientId)?.phone ?? '';
            const phone = whatsappPhone(clientPhone);
            setNotice('Adjunta manualmente en WhatsApp el PDF que descargaste.');
            window.location.assign(`https://wa.me/${phone}?text=${encodeURIComponent(quoteMessage(quote, profile))}`);
        } catch (shareError) {
            if (shareError instanceof DOMException && shareError.name === 'AbortError') return;
            setError(shareError instanceof Error ? shareError.message : 'No se pudo compartir la cotización.');
        }
    }

    async function restoreAutoBackup() {
        try {
            const stored = localStorage.getItem(AUTO_BACKUP_KEY);
            if (!stored) throw new Error('Todavía no hay un respaldo automático disponible.');
            const parsed: unknown = JSON.parse(stored);
            if (typeof parsed !== 'object' || parsed === null || !('payload' in parsed) ||
                typeof parsed.payload !== 'string' || !('createdAt' in parsed) || typeof parsed.createdAt !== 'string') {
                throw new Error('El respaldo automático guardado no es válido.');
            }
            const backup = parseCotizaFacilBackup(parsed.payload);
            if (!window.confirm(`Restaurar el respaldo automático del ${new Date(parsed.createdAt).toLocaleString('es-MX')} reemplazará los datos actuales. ¿Continuar?`)) return;
            await cotizaFacilStore.restoreBackup(backup);
            setQuotes(backup.quotes.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)));
            setClients(backup.clients.sort((a, b) => a.name.localeCompare(b.name, 'es')));
            setProfile(backup.profile);
            setNotice('Respaldo automático restaurado.');
        } catch (restoreError) {
            setError(restoreError instanceof Error ? restoreError.message : 'No se pudo restaurar el respaldo automático.');
        }
    }

    async function importBackup(event: React.ChangeEvent<HTMLInputElement>) {
        const input = event.currentTarget;
        const file = input.files?.[0];
        if (!file) return;
        setError('');

        try {
            if (file.size > MAX_BACKUP_FILE_SIZE) {
                throw new Error('El respaldo supera el límite de 10 MB.');
            }
            const backup = parseCotizaFacilBackup(await file.text());
            if (!window.confirm('Restaurar este respaldo reemplazará todas las cotizaciones, clientes y datos del negocio guardados en este dispositivo. ¿Continuar?')) {
                return;
            }
            await cotizaFacilStore.restoreBackup(backup);
            setQuotes(backup.quotes.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)));
            setClients(backup.clients.sort((a, b) => a.name.localeCompare(b.name, 'es')));
            setProfile(backup.profile);
            setNotice('Respaldo restaurado en este dispositivo.');
        } catch (restoreError) {
            setError(restoreError instanceof Error ? restoreError.message : 'No se pudo restaurar el respaldo.');
        } finally {
            input.value = '';
        }
    }

    async function clearLocalData() {
        setError('');
        if (!window.confirm('Esto eliminará permanentemente todas las cotizaciones, clientes y datos del negocio guardados en este dispositivo. Los archivos de respaldo descargados no se eliminarán. ¿Continuar?')) {
            return;
        }
        try {
            await cotizaFacilStore.clearAll();
            setQuotes([]);
            setClients([]);
            setProfile(EMPTY_PROFILE);
            setClientDraft({ name: '', phone: '', email: '' });
            setEditingClientId(null);
            setShowClientForm(false);
            setNotice('Se eliminaron los datos locales de Cotiza Fácil.');
        } catch (clearError) {
            setError(clearError instanceof Error ? clearError.message : 'No se pudieron eliminar los datos locales.');
        }
    }

    async function installApp() {
        if (!installPrompt) return;
        await installPrompt.prompt();
        const result = await installPrompt.userChoice;
        if (result.outcome === 'accepted') setNotice('Cotiza Fácil se está instalando.');
        setInstallPrompt(null);
    }

    const listedQuotes = view === 'home' ? quotes.slice(0, 4) : quotes;
    const draftTotals = calculateQuoteTotals(
        draft.items.map(item => ({
            id: item.id,
            description: item.description,
            quantity: Number(item.quantity) || 0,
            unitPrice: Number(item.unitPrice) || 0,
        })),
        Number(draft.discountPercent) || 0,
        Number(draft.taxPercent) || 0,
    );

    return (
        <div id="cotiza-facil-app" className={styles.app}>
            {loading && <div className={styles.splashScreen} role="status" aria-label="Cargando Cotiza Fácil">
                <span className={styles.splashIcon}><CircleDollarSign size={34} aria-hidden="true" /></span>
                <strong>Cotiza Fácil</strong>
                <span>Tu negocio, mejor organizado</span>
                <LoaderCircle className={styles.spinner} size={25} aria-hidden="true" />
            </div>}
            <header className={styles.topbar}>
                <div className={styles.brand}>
                    <span className={styles.brandIcon}><CircleDollarSign size={23} aria-hidden="true" /></span>
                    <span><strong>Cotiza Fácil</strong><small>Tu negocio, mejor organizado</small></span>
                </div>
                {!isStandalone && (installPrompt ? <button className={styles.installButton} type="button" onClick={() => void withLoader(installApp)}>Instalar</button> : (
                    <details className={styles.installHelp}>
                        <summary>Instalar</summary>
                        <div>
                            <strong>Agrega Cotiza Fácil a tu dispositivo</strong>
                            <p><b>Android o computadora:</b> usa “Instalar aplicación” en el menú del navegador.</p>
                            <p><b>iPhone o iPad:</b> toca Compartir y elige “Añadir a pantalla de inicio”.</p>
                        </div>
                    </details>
                ))}
            </header>

            {!online && <div className={styles.offlineNotice} role="status"><WifiOff size={16} /> Sin conexión. Tus datos se guardan en este dispositivo.</div>}
            {error && <div className={styles.errorBanner} role="alert">{error}<button type="button" aria-label="Cerrar aviso" onClick={() => setError('')}>×</button></div>}
            {notice && <div className={styles.successBanner} role="status"><Check size={16} />{notice}<button type="button" aria-label="Cerrar aviso" onClick={() => setNotice('')}>×</button></div>}

            <main className={styles.content}>
                {loading ? <div className={styles.loading} role="status">Cargando tus datos locales…</div> : <>
                    {view === 'home' && <>
                        <section className={styles.hero}>
                            <span className={styles.eyebrow}>PANEL DE NEGOCIO</span>
                            <h1>Hola{profile.ownerName ? `, ${profile.ownerName.split(' ')[0]}` : ''} 👋</h1>
                            <p>Ten tus cotizaciones y clientes en un solo lugar.</p>
                        </section>
                        <section className={styles.metrics} aria-label="Resumen de este mes">
                            <article className={styles.mainMetric}>
                                <span>Total cotizado este mes</span>
                                <strong>{money(monthTotal)}</strong>
                                <small>{monthQuotes.length} {monthQuotes.length === 1 ? 'cotización generada' : 'cotizaciones generadas'}</small>
                            </article>
                            <article className={styles.smallMetric}><span>Aceptadas</span><strong>{acceptedCount}</strong></article>
                            <article className={styles.smallMetric}><span>Pendientes</span><strong>{pendingCount}</strong></article>
                        </section>
                        <button type="button" className={styles.primaryAction} onClick={() => openEditor()}>
                            <FilePlus2 size={21} aria-hidden="true" /> Nueva cotización
                        </button>
                        <section className={styles.section}>
                            <div className={styles.sectionHeading}><h2>Cotizaciones recientes</h2><button type="button" onClick={() => setView('quotes')}>Ver todas</button></div>
                            {quotes.length === 0 ? <EmptyState text="Aún no tienes cotizaciones. Crea la primera para empezar." /> : (
                                <div className={styles.quoteList}>{listedQuotes.map(quote => <QuoteCard key={quote.id} quote={quote}
                                    onEdit={openEditor} onDuplicate={quoteToCopy => void withLoader(() => duplicateQuote(quoteToCopy))}
                                    onDelete={quoteToDelete => void withLoader(() => deleteQuote(quoteToDelete))}
                                    onShare={quoteToShare => void withLoader(() => shareQuote(quoteToShare))}
                                    onDownloadPdf={quoteToDownload => void withLoader(() => downloadQuotePdf(quoteToDownload))}
                                    pdfDownloaded={downloadedQuoteIds.has(quote.id)}
                                    />)}</div>
                            )}
                        </section>
                        <p className={styles.storageHint}>Tus datos están guardados solo en este dispositivo. Descarga un respaldo desde Perfil.</p>
                    </>}

                    {view === 'quotes' && <>
                        <PageHeading title="Cotizaciones" description={`${quotes.length} en total`} action={<button className={styles.primaryActionSmall} type="button" onClick={() => openEditor()}><Plus size={18} />Nueva</button>} />
                        {quotes.length === 0 ? <EmptyState text="Todavía no hay cotizaciones guardadas." /> : <div className={styles.quoteList}>{listedQuotes.map(quote => <QuoteCard key={quote.id} quote={quote}
                            onEdit={openEditor} onDuplicate={quoteToCopy => void withLoader(() => duplicateQuote(quoteToCopy))}
                            onDelete={quoteToDelete => void withLoader(() => deleteQuote(quoteToDelete))}
                            onShare={quoteToShare => void withLoader(() => shareQuote(quoteToShare))}
                            onDownloadPdf={quoteToDownload => void withLoader(() => downloadQuotePdf(quoteToDownload))}
                            pdfDownloaded={downloadedQuoteIds.has(quote.id)}
                            />)}</div>}
                    </>}

                    {view === 'clients' && <>
                        <PageHeading title="Clientes" description={`${clients.length} guardados`} action={<button className={styles.primaryActionSmall} type="button" onClick={() => {
                            setEditingClientId(null);
                            setClientDraft({ name: '', phone: '', email: '' });
                            setShowClientForm(true);
                        }}><Plus size={18} />Agregar</button>} />
                        {showClientForm && <form className={styles.formCard} onSubmit={event => void withLoader(() => saveClient(event))}>
                            <h2>{editingClientId ? 'Editar cliente' : 'Nuevo cliente'}</h2>
                            <label>Nombre o negocio<input autoFocus required maxLength={100} value={clientDraft.name} onChange={event => setClientDraft(current => ({ ...current, name: event.target.value }))} /></label>
                            <label>Teléfono para WhatsApp <span>(opcional, incluye +52 si es de México)</span><input type="tel" maxLength={30} autoComplete="tel" value={clientDraft.phone} onChange={event => setClientDraft(current => ({ ...current, phone: event.target.value }))} /></label>
                            <label>Correo electrónico <span>(opcional)</span><input type="email" maxLength={150} autoComplete="email" value={clientDraft.email} onChange={event => setClientDraft(current => ({ ...current, email: event.target.value }))} /></label>
                            <div className={styles.formActions}><button type="button" className={styles.secondaryButton} onClick={() => { setShowClientForm(false); setEditingClientId(null); setClientDraft({ name: '', phone: '', email: '' }); }}>Cancelar</button><button type="submit" className={styles.primaryActionSmall}>{editingClientId ? 'Guardar cambios' : 'Guardar cliente'}</button></div>
                        </form>}
                        {clients.length === 0 && !showClientForm ? <EmptyState text="Agrega tus clientes para usarlos al crear cotizaciones." /> : clients.length > 0 && <div className={styles.clientList}>{clients.map(client => <article className={styles.clientCard} key={client.id}>
                            <span className={styles.clientAvatar}><Users size={20} /></span><span className={styles.clientDetails}><strong>{client.name}</strong><small>{client.phone || client.email || 'Sin teléfono ni correo'}</small></span>
                            {client.phone && <a className={styles.clientLink} href={`https://wa.me/${whatsappPhone(client.phone)}`} target="_blank" rel="noreferrer">WhatsApp</a>}
                            <button type="button" className={styles.clientAction} aria-label={`Editar ${client.name}`} onClick={() => editClient(client)}><Pencil size={16} /></button>
                            <button type="button" className={`${styles.clientAction} ${styles.clientDelete}`} aria-label={`Eliminar ${client.name}`} onClick={() => void withLoader(() => deleteClient(client))}><Trash2 size={16} /></button>
                        </article>)}</div>}
                    </>}

                    {view === 'profile' && <>
                        <PageHeading title="Mi negocio" description="Los datos se guardan en este dispositivo." />
                        <form className={styles.formCard} onSubmit={event => void withLoader(() => saveProfile(event))}>
                            <label>Nombre del negocio<input maxLength={100} autoComplete="organization" value={profile.businessName} onChange={event => setProfile(current => ({ ...current, businessName: event.target.value }))} placeholder="Ej. Pinturas Francisco" /></label>
                            <label>Tu nombre<input maxLength={100} autoComplete="name" value={profile.ownerName} onChange={event => setProfile(current => ({ ...current, ownerName: event.target.value }))} placeholder="Nombre de contacto" /></label>
                            <label>Teléfono<input type="tel" maxLength={30} autoComplete="tel" value={profile.phone} onChange={event => setProfile(current => ({ ...current, phone: event.target.value }))} /></label>
                            <label>Correo electrónico<input type="email" maxLength={150} autoComplete="email" value={profile.email} onChange={event => setProfile(current => ({ ...current, email: event.target.value }))} /></label>
                            <button type="submit" className={styles.primaryActionSmall}>Guardar datos del negocio</button>
                        </form>
                        <section className={styles.backupCard}>
                            <div><h2>Respaldo de información</h2><p>Exporta o restaura cotizaciones, clientes y datos del negocio. La restauración reemplaza los datos actuales.</p></div>
                            <div className={styles.backupActions}>
                                <button type="button" className={styles.secondaryButton} onClick={exportBackup}><ArrowDownToLine size={18} />Descargar respaldo</button>
                                <button type="button" className={styles.secondaryButton} onClick={() => void withLoader(shareBackupByEmail)}><Mail size={18} />Enviar por correo</button>
                                <button type="button" className={styles.secondaryButton} onClick={() => backupInput.current?.click()}><Upload size={18} />Subir respaldo JSON</button>
                                {autoBackupAt && <button type="button" className={styles.secondaryButton} onClick={() => void withLoader(restoreAutoBackup)}><Upload size={18} />Restaurar respaldo automático</button>}
                                <input
                                    ref={backupInput}
                                    className={styles.visuallyHidden}
                                    type="file"
                                    accept=".json,application/json"
                                    aria-label="Seleccionar respaldo de Cotiza Fácil"
                                    onChange={event => void withLoader(() => importBackup(event))}
                                />
                            </div>
                            <p className={styles.backupStatus}>{autoBackupAt
                                ? `Último respaldo automático: ${new Date(autoBackupAt).toLocaleString('es-MX')}. Se conserva solo el más reciente.`
                                : 'Respaldo automático diario a las 4:00 a. m. (cuando la app está abierta o al volver a abrirla).'}</p>
                        </section>
                        <section className={styles.dangerCard}>
                            <div><h2>Eliminar información local</h2><p>Borra cotizaciones, clientes y el perfil de este dispositivo. Los archivos descargados se conservan.</p></div>
                            <button type="button" className={styles.dangerButton} onClick={() => void withLoader(clearLocalData)}><Trash2 size={18} />Eliminar mis datos</button>
                        </section>
                        <p className={styles.privacyLink}><a href="/privacy">Lee la política de privacidad</a></p>
                        <p className={styles.paymentNote}>Los cobros en línea aún no están habilitados. No se te solicitará información de tarjeta.</p>
                    </>}

                    {view === 'editor' && <>
                        <PageHeading title={draft.id ? 'Editar cotización' : 'Nueva cotización'} description={draft.number ?? 'Completa los datos del servicio.'} back={() => setView('quotes')} />
                        {clients.length === 0 ? <div className={styles.noClient}>
                            <Users size={28} /><h2>Primero agrega un cliente</h2><p>Necesitamos asociar cada cotización con una persona o negocio.</p>
                            <button type="button" className={styles.primaryActionSmall} onClick={() => { setShowClientForm(true); setView('clients'); }}>Agregar cliente</button>
                        </div> : <form className={styles.quoteForm} onSubmit={event => void withLoader(() => saveQuote(event))}>
                            <label>Cliente<select required value={draft.clientId} onChange={event => updateDraft('clientId', event.target.value)}>
                                <option value="" disabled>Selecciona un cliente</option>{clients.map(client => <option value={client.id} key={client.id}>{client.name}</option>)}
                            </select></label>
                            <label>Nombre de la cotización<input maxLength={120} value={draft.title} onChange={event => updateDraft('title', event.target.value)} placeholder="Ej. Pintura de fachada" /></label>
                            <div className={styles.formSectionHeading}><h2>Conceptos</h2><button type="button" className={styles.textButton} disabled={draft.items.length >= 30} onClick={() => updateDraft('items', [...draft.items, { id: newId(), description: '', quantity: '1', unitPrice: '' }])}><Plus size={17} />Añadir concepto</button></div>
                            {draft.items.map((item, index) => <fieldset className={styles.itemCard} key={item.id}>
                                <legend>Concepto {index + 1}</legend>
                                <label>Descripción<input required maxLength={150} value={item.description} onChange={event => updateDraftItem(item.id, 'description', event.target.value)} placeholder="Ej. Pintura y mano de obra" /></label>
                                <div className={styles.itemNumbers}>
                                    <label>Cantidad<input required type="number" min="0.01" max="100000" step="0.01" inputMode="decimal" value={item.quantity} onChange={event => updateDraftItem(item.id, 'quantity', event.target.value)} /></label>
                                    <label>Precio unitario<input required type="number" min="0" max="10000000" step="0.01" inputMode="decimal" value={item.unitPrice} onChange={event => updateDraftItem(item.id, 'unitPrice', event.target.value)} placeholder="0.00" /></label>
                                </div>
                                {draft.items.length > 1 && <button className={styles.removeItem} type="button" onClick={() => updateDraft('items', draft.items.filter(row => row.id !== item.id))}>Quitar concepto</button>}
                            </fieldset>)}
                            <div className={styles.taxFields}>
                                <label>Descuento %<input type="number" min="0" max="100" step="0.01" inputMode="decimal" value={draft.discountPercent} onChange={event => updateDraft('discountPercent', event.target.value)} /></label>
                                <label>Impuesto %<input type="number" min="0" max="100" step="0.01" inputMode="decimal" value={draft.taxPercent} onChange={event => updateDraft('taxPercent', event.target.value)} /></label>
                            </div>
                            <label>Estado<select value={draft.status} onChange={event => updateDraft('status', event.target.value as QuoteStatus)}>
                                {(Object.keys(STATUS_LABELS) as QuoteStatus[]).map(status => <option key={status} value={status}>{STATUS_LABELS[status]}</option>)}
                            </select></label>
                            <label>Notas <span>(opcional)</span><textarea rows={3} maxLength={1000} value={draft.notes} onChange={event => updateDraft('notes', event.target.value)} placeholder="Vigencia, condiciones o detalles adicionales" /></label>
                            <section className={styles.totalCard} aria-live="polite">
                                <div><span>Subtotal</span><strong>{money(draftTotals.subtotal)}</strong></div>
                                <div><span>Descuento</span><strong>−{money(draftTotals.discount)}</strong></div>
                                <div><span>Impuesto</span><strong>{money(draftTotals.tax)}</strong></div>
                                <div className={styles.totalLine}><span>Total</span><strong>{money(draftTotals.total)}</strong></div>
                            </section>
                            <button type="submit" className={styles.primaryAction}><Check size={20} />Guardar cotización</button>
                            <button type="button" className={styles.cancelEdit} onClick={() => setView('quotes')}>Cancelar</button>
                        </form>}
                    </>}
                </>}
            </main>

            {view !== 'editor' && <nav className={styles.bottomNav} aria-label="Navegación de Cotiza Fácil">
                <NavButton active={view === 'home'} label="Inicio" icon="home" onClick={() => setView('home')} />
                <NavButton active={view === 'quotes'} label="Cotizaciones" icon="quotes" onClick={() => setView('quotes')} />
                <NavButton active={view === 'clients'} label="Clientes" icon="clients" onClick={() => { setShowClientForm(false); setView('clients'); }} />
                <NavButton active={view === 'profile'} label="Perfil" icon="profile" onClick={() => setView('profile')} />
            </nav>}

            {busyCount > 0 && <div className={styles.busyOverlay} role="status" aria-live="polite">
                <LoaderCircle className={styles.spinner} size={25} aria-hidden="true" />
                <span>Procesando…</span>
            </div>}
        </div>
    );
}

function EmptyState({ text }: { text: string }) {
    return <div className={styles.emptyState}><FileText size={29} aria-hidden="true" /><p>{text}</p></div>;
}

function PageHeading({ title, description, action, back }: { title: string; description: string; action?: React.ReactNode; back?: () => void }) {
    return <div className={styles.pageHeading}>
        {back && <button type="button" className={styles.headingBack} onClick={back} aria-label="Volver"><ArrowLeft size={20} /></button>}
        <div><h1>{title}</h1><p>{description}</p></div>{action}
    </div>;
}

function NavButton({ active, label, icon, onClick }: { active: boolean; label: string; icon: 'home' | 'quotes' | 'clients' | 'profile'; onClick: () => void }) {
    const Icon = icon === 'home' ? House : icon === 'quotes' ? FileText : icon === 'clients' ? Users : UserRound;
    return <button type="button" className={active ? styles.navItemActive : styles.navItem} aria-current={active ? 'page' : undefined} onClick={onClick}>
        <Icon size={20} aria-hidden="true" /><span>{label}</span>
    </button>;
}
