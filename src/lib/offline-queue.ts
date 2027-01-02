/** IndexedDB queue for walk-in POS orders placed while 4G is down. Idempotent via orders.client_ref. */
import type { SupabaseClient } from '@supabase/supabase-js';

export type QueuedItem = { menu_item_id: number; qty: number; name: string; price: number; station: string };

export type QueuedOrder = {
  client_ref: string;
  items: QueuedItem[];
  payment_method: 'CASH' | 'UPI';
  total: number;
  note: string | null;
  created_at: string;
  attempts?: number;
  last_error?: string;
};

const DB_NAME = 'kiosk-pos';
const STORE = 'walkin_queue';

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(STORE)) req.result.createObjectStore(STORE, { keyPath: 'client_ref' });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function withStore<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await openDb();
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      const req = fn(tx.objectStore(STORE));
      tx.oncomplete = () => resolve(req.result);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

export const enqueue = (o: QueuedOrder) => withStore('readwrite', (s) => s.put(o));
export const listQueue = () => withStore<QueuedOrder[]>('readonly', (s) => s.getAll() as IDBRequest<QueuedOrder[]>);
export const removeQueued = (ref: string) => withStore('readwrite', (s) => s.delete(ref));

export function isNetworkError(e: unknown): boolean {
  if (typeof navigator !== 'undefined' && !navigator.onLine) return true;
  const msg = e instanceof Error ? e.message : typeof e === 'object' && e && 'message' in e ? String(e.message) : String(e);
  return /failed to fetch|network|load failed|timeout|fetch failed/i.test(msg);
}

const errMsg = (e: unknown) =>
  e instanceof Error ? e.message : typeof e === 'object' && e && 'message' in e ? String(e.message) : String(e);

/** Create (or resume) the walk-in order, add items, then atomically accept it. Returns the order id. */
export async function submitWalkIn(supabase: SupabaseClient, q: QueuedOrder): Promise<string> {
  let orderId: string;
  const ins = await supabase
    .from('orders')
    .insert({ source: 'POS', status: 'PENDING', client_ref: q.client_ref, total_amount: q.total, note: q.note })
    .select('id')
    .single();

  if (ins.error) {
    if (ins.error.code !== '23505') throw ins.error;
    // Already created on a previous (interrupted) attempt.
    const ex = await supabase.from('orders').select('id,status').eq('client_ref', q.client_ref).single();
    if (ex.error) throw ex.error;
    if (ex.data.status !== 'PENDING') return ex.data.id as string;
    orderId = ex.data.id as string;
  } else {
    orderId = ins.data.id as string;
  }

  const have = await supabase.from('order_items').select('id', { count: 'exact', head: true }).eq('order_id', orderId);
  if (have.error) throw have.error;
  if (!have.count) {
    const it = await supabase
      .from('order_items')
      .insert(q.items.map((i) => ({ order_id: orderId, menu_item_id: i.menu_item_id, qty: i.qty })));
    if (it.error) throw it.error;
  }

  const acc = await supabase.rpc('accept_order', { p_order_id: orderId, p_payment_method: q.payment_method });
  if (acc.error) throw acc.error;
  return orderId;
}

let syncing = false;

/** Push queued orders. Network errors stop the run; data errors stay queued with last_error. */
export async function syncQueue(
  supabase: SupabaseClient,
  onSynced?: (orderId: string, q: QueuedOrder) => Promise<void> | void,
): Promise<{ synced: number; failed: number }> {
  if (syncing) return { synced: 0, failed: 0 };
  syncing = true;
  let synced = 0;
  let failed = 0;
  try {
    const queue = (await listQueue()).sort((a, b) => a.created_at.localeCompare(b.created_at));
    for (const q of queue) {
      try {
        const id = await submitWalkIn(supabase, q);
        await removeQueued(q.client_ref);
        synced++;
        await onSynced?.(id, q);
      } catch (e) {
        if (isNetworkError(e)) break;
        failed++;
        await enqueue({ ...q, attempts: (q.attempts ?? 0) + 1, last_error: errMsg(e) });
      }
    }
  } finally {
    syncing = false;
  }
  return { synced, failed };
}
