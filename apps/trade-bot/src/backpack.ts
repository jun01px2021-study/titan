// The bot's TF2 backpack: the key count of the inventory watchdog, the receipt
// check before credit (#1253: gems or credits are only paid once the received
// items, with their new post-trade asset ids, are really in it) and the items
// free for a withdrawal. Steam refuses a second read of the same backpack while
// one is running, so all of them read through one `Backpack`.
import type { Logger } from "pino";

import { retry } from "./backoff";
import { withTimeout } from "./steam-call";
import type { EconItemLike } from "./steam-mapping";
import { EResult } from "./steam-results";
import { KEY_APPID, KEY_CONTEXTID, KEY_MARKET_HASH_NAME } from "./validator";

/** The part of steam-tradeoffer-manager used here. */
export interface BackpackManager {
	getInventoryContents: (
		appid: number,
		contextid: number,
		tradableOnly: boolean,
		cb: (err: Error | null, inventory: unknown) => void
	) => void;
}

const DUPLICATE = /request is a duplicate/i;
/** At most about 9 seconds of waiting: the heartbeat waits for its key count. */
const DUPLICATE_RETRY = { attempts: 4, baseMs: 1500, maxMs: 5000 };

/** Steam took the read for a repeat of one it still works on: ask again soon. */
export function isDuplicateRequest(error: unknown): boolean {
	const { eresult, message } = (error ?? {}) as {
		eresult?: number | string;
		message?: string;
	};
	return (
		Number(eresult) === EResult.DuplicateRequest ||
		DUPLICATE.test(message ?? "")
	);
}

/** One read of the backpack at a time, for every caller. */
export class Backpack {
	private readonly log: Logger;
	private readonly manager: BackpackManager;
	private readonly sleep: ((ms: number) => Promise<void>) | undefined;
	private last: Promise<unknown> = Promise.resolve();
	/** The read that has not started yet: everybody who asks now shares it. */
	private queued: Promise<EconItemLike[]> | null = null;

	constructor(options: {
		log: Logger;
		manager: BackpackManager;
		sleep?: ((ms: number) => Promise<void>) | undefined;
	}) {
		this.log = options.log;
		this.manager = options.manager;
		this.sleep = options.sleep;
	}

	/**
	 * The bot's TF2 items now. Never answered from a read that was already
	 * running: that one can miss the items of a trade that just finished.
	 */
	read(): Promise<EconItemLike[]> {
		if (this.queued) {
			return this.queued;
		}
		const turn = this.last.then(() => {
			this.queued = null;
			return this.fetch();
		});
		this.queued = turn;
		this.last = turn.catch(() => undefined);
		return turn;
	}

	private fetch(): Promise<EconItemLike[]> {
		return retry(
			() =>
				withTimeout<EconItemLike[]>("getInventoryContents", (resolve, reject) =>
					this.manager.getInventoryContents(
						KEY_APPID,
						Number(KEY_CONTEXTID),
						false,
						(err, items) =>
							err ? reject(err) : resolve(items as EconItemLike[])
					)
				),
			{
				...DUPLICATE_RETRY,
				onRetry: (_error, attempt) =>
					this.log.info({ attempt }, "backpack read refused as a duplicate"),
				shouldRetry: isDuplicateRequest,
				...(this.sleep ? { sleep: this.sleep } : {}),
			}
		);
	}
}

/** Mann Co. Supply Crate Keys among the items. */
export const countKeysIn = (items: EconItemLike[]): number =>
	items.filter((i) => i.market_hash_name === KEY_MARKET_HASH_NAME).length;

/** Whether every asset id is among the items. */
export function holdsAssets(
	items: EconItemLike[],
	assetIds: string[]
): boolean {
	const held = new Set(items.map((i) => String(i.assetid)));
	return assetIds.every((id) => held.has(id));
}
