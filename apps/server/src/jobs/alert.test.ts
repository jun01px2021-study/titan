// Job failure alerts: Discord webhook, debounced per job, re-armed on success,
// and the staff tickets channel, with or without the webhook (#2247).
// The shared (JobRun-backed) claim is tested in jobs.test.ts; here an
// in-memory claim with the same contract.
import { describe, expect, test } from "bun:test";

import {
	alertJobFailure,
	type ClaimRule,
	JOB_ALERT_WINDOW_MS,
	STAFF_ALERT_WINDOW_MS,
	STAFF_FAILING_FOR_MS,
	sendJobAlert,
} from "./alert";

const memoryClaim = () => {
	const last = new Map<string, number>();
	return {
		claim: (job: string, kind: string, now: number) => {
			const key = `${job}:${kind}`;
			const previous = last.get(key);
			if (previous !== undefined && now - previous < JOB_ALERT_WINDOW_MS) {
				return Promise.resolve(false);
			}
			last.set(key, now);
			return Promise.resolve(true);
		},
		clear: (job: string) => last.delete(`${job}:failure`),
	};
};

const URL = "https://discord.com/api/webhooks/123/abc-DEF";

const recorder = () => {
	const bodies: { embeds: { title: string; description: string }[] }[] = [];
	const fetchImpl = ((_url: string, init: RequestInit) => {
		bodies.push(JSON.parse(String(init.body)));
		return Promise.resolve(new Response(null, { status: 204 }));
	}) as unknown as typeof fetch;
	return { bodies, fetchImpl };
};

const failure = (job: string) => ({
	error: "boom",
	host: "api-1:42",
	job,
	trigger: "cron",
});

describe("alertJobFailure", () => {
	test("posts once per job per window and again after a success", async () => {
		const { bodies, fetchImpl } = recorder();
		const memory = memoryClaim();
		const { claim } = memory;
		const t0 = 1_000_000;
		expect(
			await alertJobFailure(failure("draw-x"), {
				claim,
				fetchImpl,
				now: t0,
				url: URL,
			})
		).toBe(true);
		expect(
			await alertJobFailure(failure("draw-x"), {
				claim,
				fetchImpl,
				now: t0 + 60_000,
				url: URL,
			})
		).toBe(false);
		// Another job is not debounced by the first one.
		expect(
			await alertJobFailure(failure("draw-y"), {
				claim,
				fetchImpl,
				now: t0,
				url: URL,
			})
		).toBe(true);
		expect(
			await alertJobFailure(failure("draw-x"), {
				claim,
				fetchImpl,
				now: t0 + JOB_ALERT_WINDOW_MS,
				url: URL,
			})
		).toBe(true);
		memory.clear("draw-x");
		expect(
			await alertJobFailure(failure("draw-x"), {
				claim,
				fetchImpl,
				now: t0 + JOB_ALERT_WINDOW_MS + 1,
				url: URL,
			})
		).toBe(true);
		expect(bodies).toHaveLength(4);
		expect(bodies[0]?.embeds[0]?.title).toBe("Job failed: draw-x");
		expect(bodies[0]?.embeds[0]?.description).toContain("boom");
	});

	test("does nothing without a Discord webhook URL and staff channel", async () => {
		const { bodies, fetchImpl } = recorder();
		expect(
			await alertJobFailure(failure("draw-z"), {
				fetchImpl,
				postToStaff: null,
				url: undefined,
			})
		).toBe(false);
		expect(
			await alertJobFailure(failure("draw-z"), {
				fetchImpl,
				postToStaff: null,
				url: "https://evil.example/hook",
			})
		).toBe(false);
		expect(bodies).toHaveLength(0);
	});
});

describe("in the staff tickets channel", () => {
	const staffRecorder = (result: "failed" | "queued" | "sent" = "sent") => {
		const claims: unknown[][] = [];
		const posts: { body: string; key: string }[] = [];
		return {
			claims,
			options: {
				claim: (...args: unknown[]) => {
					claims.push(args);
					return Promise.resolve(true);
				},
				now: 1_000_000,
				postToStaff: (key: string, body: Record<string, unknown>) => {
					posts.push({ body: JSON.stringify(body), key });
					return Promise.resolve(result);
				},
				url: "",
			},
			posts,
		};
	};

	test("a failed run is posted without its raw error, once the job keeps failing", async () => {
		const { claims, options, posts } = staffRecorder();
		expect(
			await alertJobFailure(
				{ ...failure("draw-x"), error: "mongodb://db-1:27017 refused" },
				options
			)
		).toBe(true);
		expect(claims).toEqual([
			[
				"draw-x",
				"failure",
				1_000_000,
				{
					failingForMs: STAFF_FAILING_FOR_MS,
					windowMs: STAFF_ALERT_WINDOW_MS,
					windows: "staffAlerts",
				},
			],
		]);
		expect(posts).toHaveLength(1);
		expect(posts[0]?.key).toBe("job:draw-x:failure:1000000");
		expect(posts[0]?.body).toContain("Job failed: draw-x");
		expect(posts[0]?.body).not.toContain("mongodb");
		expect(posts[0]?.body).not.toContain("api-1");
	});

	test("a job's own alert is posted at once, also when Discord takes it later", async () => {
		const { claims, options, posts } = staffRecorder("queued");
		const alert = {
			job: "ledger-check",
			kind: "ledger-mismatch",
			lines: ["2 balances are wrong", "**Host:** api-1"],
			staff: "2 balances are wrong",
			title: "Job alert: ledger-check",
		};
		expect(await sendJobAlert(alert, options)).toBe(true);
		expect(claims[0]?.[3]).toEqual({
			windowMs: STAFF_ALERT_WINDOW_MS,
			windows: "staffAlerts",
		});
		expect(posts[0]?.body).toContain("2 balances are wrong");
		expect(posts[0]?.body).not.toContain("api-1");
	});

	test("with the ops webhook set, both get it and neither uses up the other", async () => {
		const { bodies, fetchImpl } = recorder();
		const { claims, options, posts } = staffRecorder();
		const both = { ...options, fetchImpl, url: URL };
		expect(await alertJobFailure(failure("draw-x"), both)).toBe(true);
		expect(bodies).toHaveLength(1);
		expect(bodies[0]?.embeds[0]?.description).toContain("boom");
		expect(posts).toHaveLength(1);
		expect(posts[0]?.body).not.toContain("boom");
		expect(claims).toHaveLength(2);
		// The webhook's hour is over, the staff channel's day is not.
		const opsOnly = {
			...both,
			claim: (_job: string, _kind: string, _now: number, rule?: ClaimRule) =>
				Promise.resolve(rule?.windows !== "staffAlerts"),
		};
		expect(await alertJobFailure(failure("draw-x"), opsOnly)).toBe(true);
		expect(bodies).toHaveLength(2);
		expect(posts).toHaveLength(1);
	});

	test("says so when the post failed or was claimed before", async () => {
		const { options } = staffRecorder("failed");
		expect(await alertJobFailure(failure("draw-x"), options)).toBe(false);
		const second = staffRecorder();
		expect(
			await alertJobFailure(failure("draw-x"), {
				...second.options,
				claim: () => Promise.resolve(false),
			})
		).toBe(false);
		expect(second.posts).toHaveLength(0);
	});
});
