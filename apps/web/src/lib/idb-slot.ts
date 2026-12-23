// One value kept in this browser's IndexedDB: what is too large for
// localStorage, or not text (a picture, a video). Each slot has a small
// database of its own.

export interface IdbSlot<T> {
	/** The kept value; null with none, or where storage is off. */
	read: () => Promise<T | null>;
	/**
	 * Keeps `value` in place of the last one; null keeps nothing. Throws where
	 * storage is off or full.
	 */
	write: (value: T | null) => Promise<void>;
}

/** The slot `key` in the object store `store` of the database `name`. */
export function idbSlot<T>({
	key,
	name,
	store,
}: {
	key: string;
	name: string;
	store: string;
}): IdbSlot<T> {
	function open(): Promise<IDBDatabase> {
		return new Promise((resolve, reject) => {
			const request = indexedDB.open(name, 1);
			request.onupgradeneeded = () => request.result.createObjectStore(store);
			request.onsuccess = () => resolve(request.result);
			request.onerror = () => reject(request.error);
		});
	}

	async function run<R>(
		mode: IDBTransactionMode,
		act: (objects: IDBObjectStore) => IDBRequest<R>
	): Promise<R> {
		const db = await open();
		try {
			return await new Promise<R>((resolve, reject) => {
				const transaction = db.transaction(store, mode);
				const request = act(transaction.objectStore(store));
				// A write is kept once the transaction ends: a full disk fails there.
				transaction.oncomplete = () => resolve(request.result);
				transaction.onabort = () => reject(transaction.error);
				request.onerror = () => reject(request.error);
			});
		} finally {
			db.close();
		}
	}

	return {
		async read() {
			try {
				const value = await run<T | undefined>("readonly", (objects) =>
					objects.get(key)
				);
				return value ?? null;
			} catch {
				return null;
			}
		},
		async write(value) {
			if (value === null) {
				await run("readwrite", (objects) => objects.delete(key));
				return;
			}
			await run("readwrite", (objects) => objects.put(value, key));
		},
	};
}
