/// <reference types="bun" />
// 200 presses are one save, and a limit never loses the amount (#1823).
import { describe, expect, test } from "bun:test";

import type { CartChange } from "./cart-change";
import { createCartSaver } from "./cart-saver";

const LIMITED = new Error("too many requests");

/** A saver on a hand-driven clock, with the server's answers in a list. */
function setUp(answers: (Error | null)[] = []) {
	const sent: (readonly CartChange[])[] = [];
	const refused: unknown[] = [];
	let time = 1000;
	let next = 0;
	const waiting = new Map<number, { at: number; run: () => void }>();
	const saver = createCartSaver({
		clock: {
			clear: (id) => {
				waiting.delete(id as number);
			},
			later: (run, ms) => {
				next += 1;
				waiting.set(next, { at: time + ms, run });
				return next;
			},
		},
		failed: (error) => refused.push(error),
		now: () => time,
		retryAfter: (error) => (error === LIMITED ? 9000 : null),
		save: (changes) => {
			sent.push(changes);
			const answer = answers.shift();
			return answer ? Promise.reject(answer) : Promise.resolve();
		},
	});
	/** Let `ms` pass, with every answer that arrives in it. */
	const pass = async (ms: number) => {
		const end = time + ms;
		for (;;) {
			const due = [...waiting]
				.filter(([, timer]) => timer.at <= end)
				.sort((a, b) => a[1].at - b[1].at)
				.at(0);
			if (!due) {
				break;
			}
			waiting.delete(due[0]);
			time = Math.max(time, due[1].at);
			due[1].run();
			// biome-ignore lint/performance/noAwaitInLoops: each answer comes before the next timer
			await new Promise((resolve) => setTimeout(resolve, 0));
		}
		time = end;
	};
	return { pass, refused, saver, sent };
}

describe("createCartSaver", () => {
	test("200 presses are one save of the last number", async () => {
		const { pass, saver, sent } = setUp();
		for (let quantity = 1; quantity <= 200; quantity += 1) {
			saver.change({ itemId: "a", quantity });
		}
		expect(sent).toEqual([]);
		expect(saver.view().drafts.get("a")).toBe(200);
		await pass(1000);
		expect(sent).toEqual([[{ itemId: "a", quantity: 200 }]]);
		expect(saver.view().drafts.size).toBe(0);
	});

	test("a limit keeps the amount and saves it after the wait", async () => {
		const { pass, refused, saver, sent } = setUp([LIMITED]);
		saver.change({ itemId: "a", quantity: 60 });
		await pass(1000);
		expect(saver.view().waiting).toBe(true);
		expect(saver.view().drafts.get("a")).toBe(60);
		// Pressing on does not ask again before the wait is over.
		saver.change({ itemId: "a", quantity: 61 });
		await pass(5000);
		expect(sent).toHaveLength(1);
		await pass(5000);
		expect(sent.at(-1)).toEqual([{ itemId: "a", quantity: 61 }]);
		expect(saver.view()).toEqual({ drafts: new Map(), waiting: false });
		expect(refused).toEqual([]);
	});

	test("a refusal drops the draft and says so once", async () => {
		const gone = new Error("not in your cart");
		const { pass, refused, saver, sent } = setUp([gone]);
		saver.change({ itemId: "a", quantity: 3 });
		await pass(5000);
		expect(sent).toHaveLength(1);
		expect(refused).toEqual([gone]);
		expect(saver.view().drafts.size).toBe(0);
	});

	test("a slow hand on many lines stays under 60 saves a minute", async () => {
		const { pass, saver, sent } = setUp();
		for (let press = 1; press <= 100; press += 1) {
			saver.change({ itemId: `item-${press % 7}`, quantity: press });
			// biome-ignore lint/performance/noAwaitInLoops: the presses follow each other
			await pass(600);
		}
		expect(sent.length).toBeLessThan(60);
	});

	test("40 lines taken out quickly are a few saves, not 40 (#2123)", async () => {
		const { pass, refused, saver, sent } = setUp();
		for (let line = 1; line <= 40; line += 1) {
			saver.change({ itemId: `item-${line}`, quantity: 0 });
			// biome-ignore lint/performance/noAwaitInLoops: the presses follow each other
			await pass(line % 10 === 0 ? 100 : 0);
		}
		await pass(5000);
		expect(sent.length).toBeLessThan(40);
		expect(new Set(sent.flat().map(({ itemId }) => itemId)).size).toBe(40);
		expect(saver.view().drafts.size).toBe(0);
		expect(refused).toEqual([]);
	});

	test("lines kept by a limit are saved together after the wait", async () => {
		const { pass, saver, sent } = setUp([LIMITED]);
		for (let line = 1; line <= 40; line += 1) {
			saver.change({ itemId: `item-${line}`, quantity: 0 });
		}
		await pass(10_000);
		expect(sent.map((changes) => changes.length)).toEqual([40, 40]);
		expect(saver.view()).toEqual({ drafts: new Map(), waiting: false });
	});

	test("closing the page saves every open line in one request", () => {
		const { saver, sent } = setUp();
		saver.change({ itemId: "a", quantity: 4 });
		saver.change({ itemId: "b", quantity: 0 });
		saver.flush();
		// On its way already: closing twice does not send it again.
		saver.flush();
		expect(sent).toEqual([
			[
				{ itemId: "a", quantity: 4 },
				{ itemId: "b", quantity: 0 },
			],
		]);
		// A newer number is not on its way yet.
		saver.change({ itemId: "a", quantity: 5 });
		saver.flush();
		expect(sent.at(-1)).toEqual([{ itemId: "a", quantity: 5 }]);
	});
});
