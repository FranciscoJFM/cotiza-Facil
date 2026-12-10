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

const DATABASE_NAME = 'cotiza-facil';
const DATABASE_VERSION = 1;
const QUOTES_STORE = 'quotes';
const CLIENTS_STORE = 'clients';
const PROFILE_STORE = 'profile';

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
