import { describe, expect, test } from "bun:test";
import { QueryClient, QueryObserver } from "@tanstack/react-query";

import { activityOf, catchUp, pollEvery } from "./activity";
import { keys } from "./keys";

describe("activityOf", () => {
	test("hidden wins over everything", () => {
		expect(activityOf({ focused: true, hidden: true, playing: false })).toBe(
			"hidden"
		);
		expect(activityOf({ focused: false, hidden: true, playing: true })).toBe(
			"hidden"
		);
	});

	test("out of focus is quiet only while TF2 runs", () => {
		expect(activityOf({ focused: false, hidden: false, playing: true })).toBe(
			"quiet"
		);
		expect(activityOf({ focused: false, hidden: false, playing: false })).toBe(
			"active"
		);
	});

	test("in front is active, TF2 or not", () => {
		expect(activityOf({ focused: true, hidden: false, playing: true })).toBe(
			"active"
		);
	});
});

describe("pollEvery", () => {
	test("in front keeps the usual rate", () => {
		expect(pollEvery("active", 2000, 15_000)).toBe(2000);
		expect(pollEvery("active", 30_000, false)).toBe(30_000);
	});

	test("quiet slows down or stops", () => {
		expect(pollEvery("quiet", 2000, 15_000)).toBe(15_000);
		expect(pollEvery("quiet", 30_000, false)).toBe(false);
	});

	test("quiet is never faster than the usual rate", () => {
		expect(pollEvery("quiet", 60_000, 15_000)).toBe(60_000);
	});

	test("hidden stops polling", () => {
		expect(pollEvery("hidden", 2000, 15_000)).toBe(false);
	});
});

describe("catchUp", () => {
	/** A query on screen that counts how often it is asked. */
	async function shown(client: QueryClient, queryKey: readonly string[]) {
		const asked = { times: 0 };
		const observer = new QueryObserver(client, {
			queryFn: () => {
				asked.times += 1;
				return asked.times;
			},
			queryKey,
			staleTime: Number.POSITIVE_INFINITY,
		});
		const stop = observer.subscribe(() => undefined);
		await client.refetchQueries({ queryKey }, { cancelRefetch: false });
		return { asked, stop };
	}

	test("asks what was polled or marked old once, and nothing else", async () => {
		const client = new QueryClient();
		const servers = await shown(client, keys.servers);
		const account = await shown(client, keys.account);
		const info = await shown(client, keys.info);
		const before = [servers, account, info].map(({ asked }) => asked.times);

		// Hints behind TF2: two for the account, one for the servers.
		await Promise.all(
			[keys.account, keys.servers, keys.account].map((queryKey) =>
				client.invalidateQueries({ queryKey, refetchType: "none" })
			)
		);
		expect(account.asked.times).toBe(before[1] ?? 0);

		await catchUp(client);
		expect(
			[servers, account, info].map(
				({ asked }, i) => asked.times - (before[i] ?? 0)
			)
		).toEqual([1, 1, 0]);

		for (const { stop } of [servers, account, info]) {
			stop();
		}
		client.clear();
	});
});
