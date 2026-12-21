import { describe, expect, test } from "bun:test";

import { take } from "./sample-actions";
import { sampleHub } from "./sample-hub";
import { heldContract, takesFromBoard, takeWords } from "./take-words";
import type { HubContract } from "./types";

const NOW = Date.UTC(2026, 10, 30);

function sample(id: string): HubContract {
	const found = sampleHub(NOW, "busy").contracts.find((c) => c.id === id);
	if (!found) {
		throw new Error(`no sample contract ${id}`);
	}
	return found;
}

describe("taking a contract", () => {
	test("jobs, side and class contracts are taken, packs and quests are not", () => {
		const job = sample("job-night");
		expect(takesFromBoard(job)).toBe(true);
		expect(takesFromBoard({ ...job, kind: "side" })).toBe(true);
		expect(takesFromBoard({ ...job, kind: "class" })).toBe(true);
		expect(takesFromBoard({ ...job, kind: "challenge" })).toBe(false);
		expect(takesFromBoard({ ...job, kind: "quest" })).toBe(false);
	});

	test("the confirm names the limit and what dropping costs", () => {
		const job = {
			...sample("job-night"),
			dropFees: { overdueCents: 19_500, startCents: 11_232 },
			lateFeeCents: 1950,
			timeLimitSeconds: 86_400,
		};
		const words = takeWords(job);
		expect(words.button).toBe("Take bounty");
		expect(words.title).toBe(`Take ${job.name}?`);
		expect(words.description).toContain("The time limit of 1 d starts now.");
		expect(words.description).toContain("late fee of $19.50 credits");
		expect(words.description).toContain(
			"Dropping it costs $112.32 credits at the start, less as the timer runs down, and $195.00 credits once the time is up."
		);
		const side = takeWords({ ...job, kind: "side", lateFeeCents: 0 });
		expect(side.button).toBe("Take side contract");
		expect(side.description).toContain("Dropping it is free.");
		expect(side.signIn).toBe("Sign in to take this side contract");
		expect(takeWords({ ...job, kind: "class" }).button).toBe(
			"Take class contract"
		);
		for (const text of Object.values(words)) {
			expect(text).not.toContain("—");
		}
	});

	test("one contract at a time: the open one is named", () => {
		const hub = sampleHub(NOW, "busy");
		const open = hub.contracts.find(
			(c) => takesFromBoard(c) && c.status === "active"
		);
		expect(heldContract(hub.contracts)).toBe(open?.name ?? null);
		const free = hub.contracts.filter(
			(c) => !(c.status === "active" || c.status === "complete")
		);
		expect(heldContract(free)).toBeNull();
	});

	test("the preview takes an offered card when nothing is open", () => {
		const hub = sampleHub(NOW, "empty");
		const offered = hub.contracts.find(
			(c) => takesFromBoard(c) && c.status === "offered"
		);
		if (!offered) {
			throw new Error("no offered sample contract");
		}
		const result = take(hub, offered.id, NOW);
		expect(result.error).toBeNull();
		const run = result.hub.contracts.find((c) => c.id === offered.id);
		expect(run?.status).toBe("active");
		expect(heldContract(result.hub.contracts)).toBe(offered.name);
		expect(take(result.hub, offered.id, NOW).error).toContain(
			"one contract at a time"
		);
	});
});
