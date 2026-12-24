// One backpack read at a time for every caller: Steam answers a second read
// while one is running with "The request is a duplicate", and then a paid
// trade would wait for its credit.
import { describe, expect, test } from "bun:test";

import { sleep } from "../src/backoff";
import {
	Backpack,
	type BackpackManager,
	countKeysIn,
	holdsAssets,
	isDuplicateRequest,
} from "../src/backpack";
import type { EconItemLike } from "../src/steam-mapping";
import { captureLogger } from "./fixtures";

const key = (assetid: string): EconItemLike => ({
	appid: 440,
	assetid,
	contextid: "2",
	market_hash_name: "Mann Co. Supply Crate Key",
	tradable: true,
});

const duplicate = (eresult?: string) =>
	Object.assign(
		new Error(
			"The request is a duplicate and the action has already occurred in the past, ignored this time"
		),
		eresult === undefined ? {} : { eresult }
	);

/** Answers only when the test says so, and refuses a second read meanwhile like Steam does. */
class FakeInventory implements BackpackManager {
	items: EconItemLike[] = [key("1")];
	readonly errors: Error[] = [];
	overlaps = 0;
	reads = 0;
	private finish: (() => void) | null = null;

	getInventoryContents(
		_appid: number,
		_contextid: number,
		_tradableOnly: boolean,
		cb: (err: Error | null, inventory: EconItemLike[]) => void
	): void {
		this.reads += 1;
		if (this.finish) {
			this.overlaps += 1;
			cb(duplicate("29"), []);
			return;
		}
		// Steam answers with what the backpack held when the read began.
		const items = [...this.items];
		const error = this.errors.shift();
		this.finish = () => {
			this.finish = null;
			cb(error ?? null, items);
		};
	}

	/** Let the running read answer, and the next one start. */
	async answer(): Promise<void> {
		this.finish?.();
		await sleep(0);
	}
}

function setup() {
	const steam = new FakeInventory();
	const waits: number[] = [];
	const backpack = new Backpack({
		log: captureLogger().logger,
		manager: steam,
		sleep: (ms) => {
			waits.push(ms);
			return Promise.resolve();
		},
	});
	return { backpack, steam, waits };
}

describe("Backpack.read()", () => {
	test("two callers at once share one read and both get the items", async () => {
		const { backpack, steam } = setup();
		const count = backpack.read().then(countKeysIn);
		const held = backpack.read().then((items) => holdsAssets(items, ["1"]));
		await sleep(0);
		await steam.answer();
		expect(await count).toBe(1);
		expect(await held).toBe(true);
		expect(steam.reads).toBe(1);
		expect(steam.overlaps).toBe(0);
	});

	test("a caller during a read waits for the next one, which has the new items", async () => {
		const { backpack, steam } = setup();
		const heartbeat = backpack.read();
		await sleep(0);
		steam.items = [key("1"), key("2")]; // a trade finishes meanwhile
		const receipt = backpack.read();
		const stock = backpack.read();
		await sleep(0);
		expect(steam.reads).toBe(1);

		await steam.answer();
		expect(holdsAssets(await heartbeat, ["2"])).toBe(false);
		expect(steam.reads).toBe(2);
		await steam.answer();
		expect(holdsAssets(await receipt, ["2"])).toBe(true);
		expect(await stock).toHaveLength(2);
		expect(steam.reads).toBe(2);
		expect(steam.overlaps).toBe(0);
	});

	test("every look asks Steam again: items missing before are found without a restart", async () => {
		const { backpack, steam } = setup();
		const holdsTwo = async () => {
			const read = backpack.read();
			await sleep(0);
			await steam.answer();
			return holdsAssets(await read, ["2"]);
		};
		expect(await holdsTwo()).toBe(false); // Steam still shows the old backpack
		expect(await holdsTwo()).toBe(false);
		steam.items = [key("1"), key("2")];
		expect(await holdsTwo()).toBe(true);
		expect(steam.reads).toBe(3);
	});

	test("asks again when Steam calls the read a duplicate", async () => {
		const { backpack, steam, waits } = setup();
		steam.errors.push(duplicate("29"), duplicate());
		const read = backpack.read();
		await sleep(0);
		await steam.answer();
		await steam.answer();
		await steam.answer();
		expect(await read).toHaveLength(1);
		expect(steam.reads).toBe(3);
		expect(waits).toHaveLength(2);
	});

	test("gives up after four duplicates; the next caller reads again", async () => {
		const { backpack, steam } = setup();
		steam.errors.push(...Array.from({ length: 4 }, () => duplicate("29")));
		const failed = backpack.read().catch((error: unknown) => error);
		await sleep(0);
		for (let i = 0; i < 4; i += 1) {
			// biome-ignore lint/performance/noAwaitInLoops: one answer after the other
			await steam.answer();
		}
		expect(isDuplicateRequest(await failed)).toBe(true);
		expect(steam.reads).toBe(4);

		const next = backpack.read();
		await sleep(0);
		await steam.answer();
		expect(await next).toHaveLength(1);
	});

	test("any other error is not tried again and does not block a waiting caller", async () => {
		const { backpack, steam, waits } = setup();
		steam.errors.push(new Error("HTTP error 429"));
		const failed = backpack.read().catch((error: unknown) => error);
		await sleep(0);
		const next = backpack.read();
		await steam.answer();
		expect(String(await failed)).toContain("HTTP error 429");
		expect(waits).toHaveLength(0);
		await steam.answer();
		expect(await next).toHaveLength(1);
		expect(steam.reads).toBe(2);
	});
});
