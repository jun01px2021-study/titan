// The list in memory behind `wornTitleOf` (./equipped.ts): one value per
// player, read for everyone at most every 30 seconds. Every API request
// passes it, so it must not hold requests up (#1459):
//
// - a list that is only past its 30 seconds still answers while one reload
//   runs behind the requests; past 5 minutes the next request waits for it;
// - a change of one player (`forget`) reads that player again and nobody
//   else, before the next request goes on, so it shows at once.
const FRESH_MS = 30_000;
/** How old the list may get before a request waits for the next one. */
const STALE_MS = 5 * 60_000;
/**
 * A forget made inside a transaction may run before its commit, and a read in
 * between would see the old slot. A second forget this much later makes the
 * next request read the committed state.
 */
const SETTLE_MS = 2000;

interface Loaded<T> {
	/** 0 = not to be trusted: the next read reloads and waits. */
	loadedAt: number;
	worn: Map<string, T>;
}

export interface WornCache<T> {
	/** Drop everything (tests). */
	clear: () => void;
	/** Read `userId` again before the next answer; without one, everybody. */
	forget: (userId: string | null) => void;
	/** The value of `userId`, from memory. */
	get: (userId: string) => T | null;
	/** Up to date, but for a list past its 30 seconds (see the header). */
	keep: (onError: (error: unknown) => void, now?: Date) => Promise<void>;
	/** Up to date: a list past its 30 seconds is reloaded first. */
	load: (now?: Date) => Promise<void>;
}

/** `read` answers the values of `userIds`, or of everyone without them. */
export function createWornCache<T>(
	read: (userIds?: string[]) => Promise<Map<string, T>>
): WornCache<T> {
	let loaded: Loaded<T> | null = null;
	let reloading: Promise<void> | null = null;
	let rereading: Promise<void> | null = null;
	/** Counts the forgets, so a read knows which of them came after it began. */
	let forgets = 0;
	/** The last forget of everybody. */
	let allForgottenAt = 0;
	/** The last forget of each player, until a reload begun after it is in. */
	const forgottenAt = new Map<string, number>();
	/** Forgotten players who have not been read again yet. */
	const unread = new Set<string>();

	async function readEveryone(at: number): Promise<void> {
		const started = forgets;
		const worn = await read();
		for (const [userId, forgotten] of forgottenAt) {
			if (forgotten <= started) {
				forgottenAt.delete(userId);
				unread.delete(userId);
				continue;
			}
			// Changed while this ran: what `readForgotten` found is newer.
			const known = loaded?.worn.get(userId);
			if (known === undefined) {
				worn.delete(userId);
			} else {
				worn.set(userId, known);
			}
		}
		loaded = { loadedAt: allForgottenAt > started ? 0 : at, worn };
	}

	/** One reload at a time. */
	function reload(at: number): Promise<void> {
		reloading ??= readEveryone(at).finally(() => {
			reloading = null;
		});
		return reloading;
	}

	async function readUnread(): Promise<void> {
		const started = forgets;
		const userIds = [...unread];
		const worn = await read(userIds);
		for (const userId of userIds) {
			if (!loaded || (forgottenAt.get(userId) ?? 0) > started) {
				continue;
			}
			unread.delete(userId);
			const value = worn.get(userId);
			if (value === undefined) {
				loaded.worn.delete(userId);
			} else {
				loaded.worn.set(userId, value);
			}
		}
	}

	async function readForgotten(): Promise<void> {
		// A read under way may have begun before the last forget: one more then.
		await rereading?.catch(() => undefined);
		if (unread.size > 0) {
			rereading ??= readUnread().finally(() => {
				rereading = null;
			});
			await rereading;
		}
	}

	const isYounger = (at: number, ms: number): boolean =>
		loaded !== null &&
		loaded.loadedAt > 0 &&
		Math.abs(at - loaded.loadedAt) < ms;

	async function load(now = new Date()): Promise<void> {
		const at = now.getTime();
		if (!isYounger(at, FRESH_MS)) {
			await reload(at);
		}
		// Everybody was forgotten while that ran: what it read may be old.
		if (loaded?.loadedAt === 0) {
			await reload(at);
		}
		await readForgotten();
	}

	async function keep(
		onError: (error: unknown) => void,
		now = new Date()
	): Promise<void> {
		const at = now.getTime();
		if (!isYounger(at, STALE_MS)) {
			await load(now);
			return;
		}
		if (!(isYounger(at, FRESH_MS) || reloading)) {
			reload(at).catch(onError);
		}
		await readForgotten();
	}

	function markForgotten(userId: string | null): void {
		forgets += 1;
		if (userId) {
			forgottenAt.set(userId, forgets);
			unread.add(userId);
			loaded?.worn.delete(userId);
			return;
		}
		allForgottenAt = forgets;
		if (loaded) {
			loaded.loadedAt = 0;
		}
	}

	return {
		clear() {
			markForgotten(null);
			forgottenAt.clear();
			unread.clear();
			loaded = null;
		},
		forget(userId) {
			markForgotten(userId);
			const timer = setTimeout(() => markForgotten(userId), SETTLE_MS);
			timer.unref?.();
		},
		get: (userId) => loaded?.worn.get(userId) ?? null,
		keep,
		load,
	};
}
