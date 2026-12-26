// The staff board's copy of GitHub's issues (#497) against a stand-in for the
// API: what a run reads, what it keeps, and what an admin's move writes.
// bun test apps/server/src/services/admin/board  (local replica set, throwaway db)
import {
	afterAll,
	beforeAll,
	beforeEach,
	describe,
	expect,
	setDefaultTimeout,
	test,
} from "bun:test";
import {
	GithubIssueModel,
	GithubIssueSyncModel,
	mongoose,
	ServerLogModel,
} from "@hype/db";

import {
	clearTestDatabase,
	resetTestDatabase,
	SERVER_TEST_DB_URL,
} from "../../../testing/db";
import type { IssueDeps } from "../../support/github-issue-api";
import type { Actor } from "../../support/tickets";
import { type GithubIssueAnswer, syncGithubIssues } from "./github-sync";
import { moveIssue } from "./move";

setDefaultTimeout(60_000);

const NOW = new Date("2026-12-24T12:00:00.000Z");
const MINUTE = 60_000;
const at = (minutesAgo: number) =>
	new Date(NOW.getTime() - minutesAgo * MINUTE).toISOString();

const issue = (
	number: number,
	fields: Partial<GithubIssueAnswer> = {}
): GithubIssueAnswer => ({
	assignees: [{ login: "octocat" }],
	closed_at: null,
	created_at: at(1000 - number),
	html_url: `https://github.com/o/r/issues/${number}`,
	labels: [{ name: "type:bug" }],
	number,
	state: "open",
	title: `Issue ${number}`,
	updated_at: at(60),
	...fields,
});

/** A repo with these issues; `calls` lists what was asked. */
function fakeRepo(issues: GithubIssueAnswer[]) {
	const calls: string[] = [];
	const list = (query: URLSearchParams) => {
		const since = query.get("since");
		const size = Number(query.get("per_page"));
		const page = Number(query.get("page"));
		return issues
			.filter((i) => query.get("state") === "all" || i.state === "open")
			.filter((i) => !since || Date.parse(i.updated_at) >= Date.parse(since))
			.sort((a, b) =>
				query.get("sort") === "updated"
					? a.updated_at.localeCompare(b.updated_at)
					: a.created_at.localeCompare(b.created_at)
			)
			.slice((page - 1) * size, page * size);
	};
	const answer = (url: string, method: string, body: unknown): Response => {
		const { pathname, searchParams } = new URL(url);
		const path = decodeURIComponent(pathname.replace("/repos/o/r", ""));
		calls.push(`${method} ${path}`);
		const [, , number, , label] = path.split("/");
		if (!number) {
			return Response.json(list(searchParams));
		}
		const found = issues.find((i) => i.number === Number(number));
		if (!found) {
			return Response.json({ message: "Not Found" }, { status: 404 });
		}
		if (method === "POST") {
			found.labels.push(...(body as { labels: string[] }).labels);
		} else if (method === "DELETE") {
			found.labels = found.labels.filter(
				(l) => (typeof l === "string" ? l : l.name) !== label
			);
		}
		return Response.json(method === "GET" ? found : found.labels);
	};
	const doFetch = ((url: string, init: RequestInit) =>
		Promise.resolve(
			answer(
				url,
				init.method ?? "GET",
				init.body ? JSON.parse(String(init.body)) : null
			)
		)) as unknown as typeof fetch;
	const deps: IssueDeps = {
		fetch: doFetch,
		now: NOW,
		repo: "o/r",
		token: "gh-test",
	};
	return { calls, deps, issues };
}

const stored = (number: number) => GithubIssueModel.findOne({ number }).lean();

beforeAll(async () => {
	process.env.NODE_ENV = "test";
	await mongoose.connect(SERVER_TEST_DB_URL);
	await resetTestDatabase();
	await GithubIssueModel.createIndexes();
}, 120_000);

beforeEach(async () => {
	await GithubIssueModel.deleteMany({});
	await GithubIssueSyncModel.deleteMany({});
});

afterAll(async () => {
	await clearTestDatabase();
	await mongoose.disconnect();
}, 60_000);

describe("the copy of GitHub's issues", () => {
	test("without a token nothing is asked", async () => {
		const { calls, deps } = fakeRepo([issue(1)]);
		const result = await syncGithubIssues({ ...deps, token: "" });
		expect(result.off).toBe(true);
		expect(calls).toEqual([]);
	});

	test("the first run keeps every open issue, and no pull request", async () => {
		const longAgo = at(60 * 24 * 90);
		const repo = fakeRepo([
			...Array.from({ length: 130 }, (_, i) =>
				issue(i + 1, { updated_at: longAgo })
			),
			issue(200, { pull_request: {} }),
			issue(201, { closed_at: at(60), state: "closed" }),
		]);
		expect((await syncGithubIssues(repo.deps)).full).toBe(true);
		expect(await GithubIssueModel.countDocuments({ state: "open" })).toBe(130);
		expect(await stored(200)).toBeNull();
		expect(await stored(201)).toMatchObject({ state: "closed" });
		expect(await stored(1)).toMatchObject({
			assignees: ["octocat"],
			labels: ["type:bug"],
			title: "Issue 1",
		});
	});

	test("the next run asks once, for what changed", async () => {
		const repo = fakeRepo([issue(1), issue(2)]);
		await syncGithubIssues(repo.deps);
		repo.calls.length = 0;
		Object.assign(repo.issues[0] ?? {}, {
			closed_at: at(-5),
			state: "closed",
			updated_at: at(-5),
		});
		const later = new Date(NOW.getTime() + 10 * MINUTE);
		const result = await syncGithubIssues({ ...repo.deps, now: later });
		expect(result.full).toBe(false);
		expect(repo.calls).toEqual(["GET /issues"]);
		expect((await stored(1))?.state).toBe("closed");
		expect((await stored(2))?.state).toBe("open");
		const row = await GithubIssueSyncModel.findById("o/r").lean();
		expect(row?.syncedAt).toEqual(later);
	});

	test("more changes than one page holds are all read", async () => {
		// All in the same second, so the page number has to go on.
		const repo = fakeRepo(
			Array.from({ length: 250 }, (_, i) =>
				issue(i + 1, { updated_at: at(30) })
			)
		);
		await syncGithubIssues(repo.deps);
		expect(await GithubIssueModel.countDocuments({})).toBe(250);
	});

	test("an issue that left the repo leaves the copy with the daily read", async () => {
		const repo = fakeRepo([issue(1), issue(2)]);
		await syncGithubIssues(repo.deps);
		repo.issues.splice(0, 1);
		const tomorrow = new Date(NOW.getTime() + 25 * 60 * MINUTE);
		const result = await syncGithubIssues({ ...repo.deps, now: tomorrow });
		expect(result.removed).toBe(1);
		expect(await stored(1)).toBeNull();
		expect(await stored(2)).not.toBeNull();
	});

	test("GitHub's hourly limit ends a run without an error, and it goes on after it", async () => {
		const repo = fakeRepo([issue(1)]);
		const until = new Date(NOW.getTime() + 20 * MINUTE);
		let asked = 0;
		const refuse = (() => {
			asked += 1;
			return Promise.resolve(
				Response.json(
					{ message: "API rate limit exceeded" },
					{
						headers: {
							"x-ratelimit-remaining": "0",
							"x-ratelimit-reset": String(until.getTime() / 1000),
						},
						status: 403,
					}
				)
			);
		}) as unknown as typeof fetch;
		// The limit is remembered per token: one of its own.
		const deps: IssueDeps = { ...repo.deps, token: "gh-limited" };
		const result = await syncGithubIssues({ ...deps, fetch: refuse });
		expect(result.limitedUntil).toBe(until.toISOString());
		const row = await GithubIssueSyncModel.findById("o/r").lean();
		expect(row?.syncedAt ?? null).toBeNull();
		// Before that time nothing is asked, neither by the job nor by a move.
		const early = { ...deps, now: new Date(NOW.getTime() + 5 * MINUTE) };
		await syncGithubIssues({ ...early, fetch: refuse });
		expect(asked).toBe(1);
		expect(repo.calls).toEqual([]);
		const after = { ...deps, now: new Date(until.getTime() + 1000) };
		const next = await syncGithubIssues(after);
		expect(next).toMatchObject({ full: true, limitedUntil: null });
		expect(await stored(1)).not.toBeNull();
	});
});

describe("moving an issue", () => {
	const actor = (role: string): Actor => ({
		name: "Staff",
		role,
		steamId: null,
		userId: String(new mongoose.Types.ObjectId()),
	});
	const errorOf = (work: Promise<unknown>) =>
		work.then(
			() => null,
			(error: { code?: string }) => error.code ?? "plain"
		);

	test("an admin's move changes the labels there and in the copy", async () => {
		const repo = fakeRepo([issue(7, { labels: [{ name: "status:blocked" }] })]);
		await syncGithubIssues(repo.deps);
		repo.calls.length = 0;
		await moveIssue(actor("admin"), 7, "in-progress", repo.deps);
		expect(repo.calls).toEqual([
			"GET /issues/7",
			"POST /issues/7/labels",
			"DELETE /issues/7/labels/status:blocked",
		]);
		expect((await stored(7))?.labels).toEqual(["status:in-progress"]);
		expect(
			await ServerLogModel.countDocuments({
				message: { $regex: "moved GitHub issue #7 " },
			})
		).toBe(1);
		// Sent again: already there, nothing is written.
		repo.calls.length = 0;
		await moveIssue(actor("admin"), 7, "in-progress", repo.deps);
		expect(repo.calls).toEqual(["GET /issues/7"]);
	});

	test("a mod, a missing token and a closed issue are refused", async () => {
		const repo = fakeRepo([issue(8, { closed_at: at(1), state: "closed" })]);
		const { deps } = repo;
		expect(await errorOf(moveIssue(actor("mod"), 8, "waiting", deps))).toBe(
			"FORBIDDEN"
		);
		expect(
			await errorOf(
				moveIssue(actor("admin"), 8, "waiting", { ...deps, token: "" })
			)
		).toBe("GITHUB_OFF");
		expect(repo.calls).toEqual([]);
		expect(await errorOf(moveIssue(actor("admin"), 8, "waiting", deps))).toBe(
			"MOVE_NOT_ALLOWED"
		);
		expect(await errorOf(moveIssue(actor("admin"), 9, "waiting", deps))).toBe(
			"NOT_FOUND"
		);
		expect(repo.calls).toEqual(["GET /issues/8", "GET /issues/9"]);
	});
});
