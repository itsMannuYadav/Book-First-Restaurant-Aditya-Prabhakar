/**
 * What the dashboard keeps on this device so it can work without internet:
 * a copy of the last screen data ("kv") and work waiting to be sent ("outbox").
 * Reads give nothing when the browser has no storage; saving work throws, so
 * nobody is told an order is safe when it isn't.
 */
const NAME = "mymenu-offline";
const KV = "kv";
const OUTBOX = "outbox";

let opening: Promise<IDBDatabase> | null = null;

function open(): Promise<IDBDatabase> {
  opening ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(NAME, 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore(KV);
      request.result.createObjectStore(OUTBOX, { keyPath: "seq", autoIncrement: true });
    };
    request.onsuccess = () => {
      const db = request.result;
      db.onclose = () => (opening = null);
      db.onversionchange = () => {
        db.close();
        opening = null;
      };
      resolve(db);
    };
    request.onerror = () => reject(request.error);
  }).catch((err) => {
    opening = null;
    throw err;
  });
  return opening;
}

/** Runs one transaction; resolves only once it is really on disk. */
async function run<T>(
  stores: string[],
  mode: IDBTransactionMode,
  work: (tx: IDBTransaction, give: (value: T) => void) => void,
): Promise<T | undefined> {
  const db = await open();
  return new Promise<T | undefined>((resolve, reject) => {
    // Strict: a power cut right after "Paid" must not lose the bill.
    const tx = db.transaction(stores, mode, mode === "readwrite" ? { durability: "strict" } : undefined);
    let out: T | undefined;
    tx.oncomplete = () => resolve(out);
    tx.onabort = () => reject(tx.error ?? new Error("Nothing was saved on this device."));
    try {
      work(tx, (value) => (out = value));
    } catch (err) {
      tx.abort();
      reject(err);
    }
  });
}

/**
 * Some browsers (Safari above all) now and then never answer when storage is
 * opened. Copies are only a help, so nothing on screen may wait for them.
 */
const PATIENCE_MS = 3_000;
function soon<T>(work: Promise<T>): Promise<T | undefined> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const limit = new Promise<undefined>((resolve) => {
    timer = setTimeout(() => resolve(undefined), PATIENCE_MS);
  });
  return Promise.race([work, limit]).finally(() => clearTimeout(timer));
}

export async function kvGet<T>(key: string): Promise<T | undefined> {
  try {
    return await soon(
      run<T>([KV], "readonly", (tx, give) => {
        const request = tx.objectStore(KV).get(key);
        request.onsuccess = () => give(request.result as T);
      }),
    );
  } catch {
    return undefined;
  }
}

/** Best effort: a full or blocked disk only costs offline use. */
export async function kvSet(key: string, value: unknown): Promise<void> {
  try {
    await run([KV], "readwrite", (tx) => void tx.objectStore(KV).put(value, key));
  } catch {
    // ignore
  }
}

/** Forgets one account's copies when they sign out of a shared device. */
export async function kvForget(uid: string): Promise<void> {
  try {
    await soon(
      run([KV], "readwrite", (tx) => {
        const store = tx.objectStore(KV);
        const request = store.getAllKeys();
        request.onsuccess = () => {
          for (const key of request.result) if (String(key).endsWith(`:${uid}`)) store.delete(key);
        };
      }),
    );
  } catch {
    // ignore
  }
}

export async function outboxAll<T>(): Promise<T[]> {
  return (
    (await run<T[]>([OUTBOX], "readonly", (tx, give) => {
      const request = tx.objectStore(OUTBOX).getAll();
      request.onsuccess = () => give(request.result as T[]);
    })) ?? []
  );
}

export async function outboxAdd(op: object): Promise<void> {
  await run([OUTBOX], "readwrite", (tx) => void tx.objectStore(OUTBOX).add(op));
}

export async function outboxPut(op: object): Promise<void> {
  await run([OUTBOX], "readwrite", (tx) => void tx.objectStore(OUTBOX).put(op));
}

export async function outboxRemove(seq: number): Promise<void> {
  await run([OUTBOX], "readwrite", (tx) => void tx.objectStore(OUTBOX).delete(seq));
}

/** This browser's own series of bill numbers at one restaurant. */
type Device = { number: number; next: Record<string, number> };
const deviceKey = (restaurantId: string) => `device:${restaurantId}`;

export async function hasDevice(restaurantId: string): Promise<boolean> {
  return Boolean(await kvGet<Device>(deviceKey(restaurantId)));
}

/** Keeps the first number if two tabs register at once. */
export async function saveDevice(restaurantId: string, number: number): Promise<void> {
  await run([KV], "readwrite", (tx) => {
    const store = tx.objectStore(KV);
    const request = store.get(deviceKey(restaurantId));
    request.onsuccess = () => {
      if (!request.result) store.put({ number, next: {} } satisfies Device, deviceKey(restaurantId));
    };
  });
}

/**
 * Takes the next bill numbers and stores the bills in one step, so a number is
 * never used twice nor lost, even with two tabs open. Undefined when this
 * device has no series yet.
 */
export async function outboxAddNumbered<T extends object>(
  restaurantId: string,
  fyKey: string,
  count: number,
  make: (device: number, number: number, index: number) => T,
): Promise<T[] | undefined> {
  return run<T[]>([KV, OUTBOX], "readwrite", (tx, give) => {
    const kv = tx.objectStore(KV);
    const request = kv.get(deviceKey(restaurantId));
    request.onsuccess = () => {
      const device = request.result as Device | undefined;
      if (!device) return;
      const number = device.next[fyKey] ?? 1;
      kv.put({ ...device, next: { ...device.next, [fyKey]: number + count } }, deviceKey(restaurantId));
      const ops = Array.from({ length: count }, (_, i) => make(device.number, number + i, i));
      for (const op of ops) tx.objectStore(OUTBOX).add(op);
      give(ops);
    };
  });
}
