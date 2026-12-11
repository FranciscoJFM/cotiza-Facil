export type QuoteStatus = 'draft' | 'sent' | 'accepted' | 'rejected' | 'expired';

export type QuoteItem = {
    id: string;
    description: string;
    quantity: number;
    unitPrice: number;
};

export type Quote = {
    id: string;
    number: string;
    title: string;
    clientId: string;
    clientName: string;
    items: QuoteItem[];
    discountPercent: number;
    taxPercent: number;
    status: QuoteStatus;
    notes: string;
    createdAt: string;
    updatedAt: string;
};

export type QuoteClient = {
    id: string;
    name: string;
    phone: string;
    email: string;
    createdAt: string;
};

export type BusinessProfile = {
    id: 'business-profile';
    businessName: string;
    ownerName: string;
    phone: string;
    email: string;
};

export type QuoteTotals = {
    subtotal: number;
    discount: number;
    taxableAmount: number;
    tax: number;
    total: number;
};

export type CotizaFacilBackup = {
    formatVersion: 1;
    profile: BusinessProfile;
    clients: QuoteClient[];
    quotes: Quote[];
};

const DATABASE_NAME = 'cotiza-facil';
const DATABASE_VERSION = 1;
const QUOTES_STORE = 'quotes';
const CLIENTS_STORE = 'clients';
const PROFILE_STORE = 'profile';
const BACKUP_STORES = [QUOTES_STORE, CLIENTS_STORE, PROFILE_STORE] as const;
const QUOTE_STATUSES: QuoteStatus[] = ['draft', 'sent', 'accepted', 'rejected', 'expired'];

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isString(value: unknown, maxLength: number): value is string {
    return typeof value === 'string' && value.length <= maxLength;
}

function isTimestamp(value: unknown): value is string {
    return typeof value === 'string' && Number.isFinite(Date.parse(value));
}

function isBusinessProfile(value: unknown): value is BusinessProfile {
    return isRecord(value) &&
        value.id === 'business-profile' &&
        isString(value.businessName, 100) &&
        isString(value.ownerName, 100) &&
        isString(value.phone, 30) &&
        isString(value.email, 150);
}

function isQuoteClient(value: unknown): value is QuoteClient {
    return isRecord(value) &&
        isString(value.id, 100) && value.id.length > 0 &&
        isString(value.name, 100) && value.name.trim().length > 0 &&
        isString(value.phone, 30) &&
        isString(value.email, 150) &&
        isTimestamp(value.createdAt);
}

function isQuoteItem(value: unknown): value is QuoteItem {
    return isRecord(value) &&
        isString(value.id, 100) && value.id.length > 0 &&
        isString(value.description, 150) && value.description.trim().length > 0 &&
        typeof value.quantity === 'number' && Number.isFinite(value.quantity) && value.quantity > 0 &&
        typeof value.unitPrice === 'number' && Number.isFinite(value.unitPrice) && value.unitPrice >= 0;
}

function isQuote(value: unknown): value is Quote {
    return isRecord(value) &&
        isString(value.id, 100) && value.id.length > 0 &&
        isString(value.number, 100) && value.number.length > 0 &&
        isString(value.title, 150) &&
        isString(value.clientId, 100) && value.clientId.length > 0 &&
        isString(value.clientName, 100) && value.clientName.length > 0 &&
        Array.isArray(value.items) && value.items.length > 0 && value.items.length <= 30 &&
        value.items.every(isQuoteItem) &&
        new Set(value.items.map(item => item.id)).size === value.items.length &&
        typeof value.discountPercent === 'number' && Number.isFinite(value.discountPercent) &&
        value.discountPercent >= 0 && value.discountPercent <= 100 &&
        typeof value.taxPercent === 'number' && Number.isFinite(value.taxPercent) &&
        value.taxPercent >= 0 && value.taxPercent <= 100 &&
        typeof value.status === 'string' && QUOTE_STATUSES.includes(value.status as QuoteStatus) &&
        isString(value.notes, 1000) &&
        isTimestamp(value.createdAt) &&
        isTimestamp(value.updatedAt);
}

export function parseCotizaFacilBackup(json: string): CotizaFacilBackup {
    let value: unknown;
    try {
        value = JSON.parse(json);
    } catch {
        throw new Error('El archivo no contiene un JSON válido.');
    }

    if (!isRecord(value) ||
        (value.formatVersion !== undefined && value.formatVersion !== 1) ||
        !isBusinessProfile(value.profile) ||
        !Array.isArray(value.clients) || value.clients.length > 10_000 ||
        !value.clients.every(isQuoteClient) ||
        !Array.isArray(value.quotes) || value.quotes.length > 10_000 ||
        !value.quotes.every(isQuote)) {
        throw new Error('El archivo no es un respaldo válido de Cotiza Fácil.');
    }

    const clientIds = value.clients.map(client => client.id);
    const quoteIds = value.quotes.map(quote => quote.id);
    if (new Set(clientIds).size !== clientIds.length || new Set(quoteIds).size !== quoteIds.length) {
        throw new Error('El respaldo contiene identificadores duplicados.');
    }

    return {
        formatVersion: 1,
        profile: value.profile,
        clients: value.clients,
        quotes: value.quotes,
    };
}

function requestResult<T>(request: IDBRequest<T>): Promise<T> {
    return new Promise((resolve, reject) => {
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error ?? new Error('No se pudo completar la operación local.'));
    });
}

function transactionResult(transaction: IDBTransaction): Promise<void> {
    return new Promise((resolve, reject) => {
        transaction.oncomplete = () => resolve();
        transaction.onerror = () => reject(transaction.error ?? new Error('No se pudo guardar la información local.'));
        transaction.onabort = () => reject(transaction.error ?? new Error('Se canceló el guardado local.'));
    });
}

function openDatabase(): Promise<IDBDatabase> {
    if (typeof indexedDB === 'undefined') {
        return Promise.reject(new Error('Este navegador no permite almacenamiento local. Prueba con una versión reciente de Chrome, Safari o Firefox.'));
    }

    return new Promise((resolve, reject) => {
        const request = indexedDB.open(DATABASE_NAME, DATABASE_VERSION);
        let blocked = false;
        request.onupgradeneeded = () => {
            const database = request.result;
            if (!database.objectStoreNames.contains(QUOTES_STORE)) {
                database.createObjectStore(QUOTES_STORE, { keyPath: 'id' });
            }
            if (!database.objectStoreNames.contains(CLIENTS_STORE)) {
                database.createObjectStore(CLIENTS_STORE, { keyPath: 'id' });
            }
            if (!database.objectStoreNames.contains(PROFILE_STORE)) {
                database.createObjectStore(PROFILE_STORE, { keyPath: 'id' });
            }
        };
        request.onsuccess = () => {
            if (blocked) {
                request.result.close();
                return;
            }
            request.result.onversionchange = () => request.result.close();
            resolve(request.result);
        };
        request.onerror = () => reject(request.error ?? new Error('No se pudo abrir la base local de Cotiza Fácil.'));
        request.onblocked = () => {
            blocked = true;
            reject(new Error('Cierra otras pestañas de Cotiza Fácil y vuelve a intentarlo.'));
        };
    });
}

async function readAll<T>(storeName: string): Promise<T[]> {
    const database = await openDatabase();
    try {
        const transaction = database.transaction(storeName, 'readonly');
        const done = transactionResult(transaction);
        const valuesRequest = requestResult(transaction.objectStore(storeName).getAll() as IDBRequest<T[]>);
        const [values] = await Promise.all([valuesRequest, done]);
        return values;
    } finally {
        database.close();
    }
}

async function writeRecord<T>(storeName: string, record: T): Promise<void> {
    const database = await openDatabase();
    try {
        const transaction = database.transaction(storeName, 'readwrite');
        const done = transactionResult(transaction);
        transaction.objectStore(storeName).put(record);
        await done;
    } finally {
        database.close();
    }
}

async function removeRecord(storeName: string, id: string): Promise<void> {
    const database = await openDatabase();
    try {
        const transaction = database.transaction(storeName, 'readwrite');
        const done = transactionResult(transaction);
        transaction.objectStore(storeName).delete(id);
        await done;
    } finally {
        database.close();
    }
}

async function replaceAllRecords(backup: CotizaFacilBackup): Promise<void> {
    const database = await openDatabase();
    try {
        const transaction = database.transaction([...BACKUP_STORES], 'readwrite');
        const done = transactionResult(transaction);
        const quotesStore = transaction.objectStore(QUOTES_STORE);
        const clientsStore = transaction.objectStore(CLIENTS_STORE);
        const profileStore = transaction.objectStore(PROFILE_STORE);
        quotesStore.clear();
        clientsStore.clear();
        profileStore.clear();
        backup.quotes.forEach(quote => quotesStore.put(quote));
        backup.clients.forEach(client => clientsStore.put(client));
        profileStore.put(backup.profile);
        await done;
    } finally {
        database.close();
    }
}

async function clearAllRecords(): Promise<void> {
    const database = await openDatabase();
    try {
        const transaction = database.transaction([...BACKUP_STORES], 'readwrite');
        const done = transactionResult(transaction);
        BACKUP_STORES.forEach(storeName => transaction.objectStore(storeName).clear());
        await done;
    } finally {
        database.close();
    }
}

export function calculateQuoteTotals(
    items: QuoteItem[],
    discountPercent: number,
    taxPercent: number,
): QuoteTotals {
    const subtotal = roundCurrency(items.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0));
    const discount = roundCurrency(subtotal * (discountPercent / 100));
    const taxableAmount = roundCurrency(subtotal - discount);
    const tax = roundCurrency(taxableAmount * (taxPercent / 100));
    return { subtotal, discount, taxableAmount, tax, total: roundCurrency(taxableAmount + tax) };
}

function roundCurrency(amount: number): number {
    return Math.round((amount + Number.EPSILON) * 100) / 100;
}

export const cotizaFacilStore = {
    getQuotes: () => readAll<Quote>(QUOTES_STORE),
    saveQuote: (quote: Quote) => writeRecord(QUOTES_STORE, quote),
    deleteQuote: (id: string) => removeRecord(QUOTES_STORE, id),
    getClients: () => readAll<QuoteClient>(CLIENTS_STORE),
    saveClient: (client: QuoteClient) => writeRecord(CLIENTS_STORE, client),
    deleteClient: (id: string) => removeRecord(CLIENTS_STORE, id),
    restoreBackup: replaceAllRecords,
    clearAll: clearAllRecords,
    getProfile: async (): Promise<BusinessProfile | undefined> => {
        const database = await openDatabase();
        try {
            const transaction = database.transaction(PROFILE_STORE, 'readonly');
            const done = transactionResult(transaction);
            const profileRequest = requestResult(
                transaction.objectStore(PROFILE_STORE).get('business-profile') as IDBRequest<BusinessProfile | undefined>,
            );
            const [profile] = await Promise.all([profileRequest, done]);
            return profile;
        } finally {
            database.close();
        }
    },
    saveProfile: (profile: BusinessProfile) => writeRecord(PROFILE_STORE, profile),
};
