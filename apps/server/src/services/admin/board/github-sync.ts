// The staff board's stored copy of the code repo's issues (#497), brought up
// to date by the `github-issues-sync` job (jobs/pkg-support.ts). GitHub sends
// titan no issue events (services/github/webhook.ts takes pull requests only),
// so each run asks for what changed since the last one: one call when little
// did. A view of the board reads the copy and never asks GitHub.
//
// Once a day every open issue is read as well, so one that was moved to
// another repo or deleted (no change is ever listed for it) leaves the board.
// How far the copy is, is written down only after the issues are, so a run
// that is cut off is simply done again, and one that meets GitHub's hourly
// limit ends there and goes on after it (#2196). Off without GITHUB_ISSUES_TOKEN.
import { GithubIssueModel, GithubIssueSyncModel } from "@hype/db";

import {
	GithubError,
	GithubLimitError,
	github,
	type IssueDeps,
	issueFilingEnabled,
	issuesRepoOf,
} from "../../support/github-issue-api";

const DAY_MS = 86_400_000;
/** GitHub's page size limit. */
const PAGE = 100;
/** Calls of one kind in a run, at most; the next run goes on from there. */
const MAX_PAGES = 30;
/** Open issues in the copy but not in GitHub's list, asked for one by one. */
const MAX_LOOKUPS = 20;
/** Read again from a little before the last change: GitHub lists some late. */
const OVERLAP_MS = 2 * 60_000;
const FULL_EVERY_MS = DAY_MS;
/** The first run also reads the issues closed this long ago, for "Done". */
const FIRST_DAYS = 14;
/** Closed issues leave the copy after this; the board shows far fewer days. */
const KEEP_CLOSED_DAYS = 30;

/** The parts of GitHub's issue the copy keeps. */
export interface GithubIssueAnswer {
	assignees?: { login: string }[] | null;
	closed_at: string | null;
	created_at: string;
	html_url: string;
	labels: (string | { name?: string | null })[];
	number: number;
	/** Set on a pull request, which GitHub lists among the issues. */
	pull_request?: unknown;
	state: string;
	title: string;
	updated_at: string;
}

/** Label names of a GitHub answer. */
export const labelNames = (labels: GithubIssueAnswer["labels"]): string[] =>
	labels.flatMap((label) => {
		const name = typeof label === "string" ? label : label.name;
		return name ? [name] : [];
	});

/** One issue as the copy keeps it. */
export const issueRowOf = (issue: GithubIssueAnswer) => ({
	assignees: (issue.assignees ?? []).map((a) => a.login),
	closedAt: issue.closed_at ? new Date(issue.closed_at) : null,
	labels: labelNames(issue.labels),
	number: issue.number,
	openedAt: new Date(issue.created_at),
	state: issue.state === "closed" ? ("closed" as const) : ("open" as const),
	title: issue.title,
	updatedAt: new Date(issue.updated_at),
	url: issue.html_url,
});

/**
 * Writes issues into the copy; pull requests are left out, and an answer
 * older than what the copy has changes nothing.
 */
async function store(issues: GithubIssueAnswer[]): Promise<number> {
	const rows = issues.filter((i) => !i.pull_request).map(issueRowOf);
	if (rows.length === 0) {
		return 0;
	}
	const newer = await GithubIssueModel.find(
		{
			$or: rows.map(({ number, updatedAt }) => ({
				number,
				updatedAt: { $gt: updatedAt },
			})),
		},
		{ number: 1 }
	).lean<{ number: number }[]>();
	const skip = new Set(newer.map((row) => row.number));
	const fresh = rows.filter((row) => !skip.has(row.number));
	if (fresh.length > 0) {
		await GithubIssueModel.bulkWrite(
			fresh.map((row) => ({
				updateOne: {
					filter: { number: row.number },
					update: { $set: row },
					upsert: true,
				},
			}))
		);
	}
	return fresh.length;
}

const listPath = (query: Record<string, string>, page: number) =>
	`/issues?${new URLSearchParams({
		...query,
		page: String(page),
		per_page: String(PAGE),
	})}`;

/**
 * What changed since `from`, oldest change first. The next page starts at the
 * last change read, not at a page number: issues move up the list while it is
 * read, and one would be missed at the edge of a page.
 */
async function readChanges(
	deps: IssueDeps,
	repo: string,
	from: Date
): Promise<number> {
	let since = from.toISOString();
	let page = 1;
	let stored = 0;
	for (let call = 0; call < MAX_PAGES && !deps.signal?.aborted; call += 1) {
		// biome-ignore lint/performance/noAwaitInLoops: each page starts where the last one ended
		const issues = await github<GithubIssueAnswer[]>(
			deps,
			listPath({ direction: "asc", since, sort: "updated", state: "all" }, page)
		);
		stored += await store(issues);
		const last = issues.at(-1)?.updated_at;
		if (last) {
			await GithubIssueSyncModel.updateOne(
				{ _id: repo },
				{ $max: { since: new Date(last) } },
				{ upsert: true }
			);
		}
		if (!last || issues.length < PAGE) {
			break;
		}
		// A whole page of the same second: go on by page number.
		const next = new Date(last).toISOString();
		page = next === since ? page + 1 : 1;
		since = next;
	}
	return stored;
}

/** One issue now, or null when it is not in this repo any more. */
async function readOne(
	deps: IssueDeps,
	repo: string,
	number: number
): Promise<GithubIssueAnswer | null> {
	try {
		const issue = await github<GithubIssueAnswer>(deps, `/issues/${number}`);
		// A moved issue answers with the one in its new repo.
		const here = `/${repo}/issues/${number}`.toLowerCase();
		return issue.html_url.toLowerCase().endsWith(here) ? issue : null;
	} catch (error) {
		if (
			error instanceof GithubError &&
			(error.status === 404 || error.status === 410)
		) {
			return null;
		}
		throw error;
	}
}

/** Every open issue, then a look at each one GitHub did not list. */
async function readAllOpen(deps: IssueDeps, repo: string) {
	const seen = new Set<number>();
	let stored = 0;
	let whole = false;
	for (let page = 1; page <= MAX_PAGES && !deps.signal?.aborted; page += 1) {
		// biome-ignore lint/performance/noAwaitInLoops: one page at a time, up to the last
		const issues = await github<GithubIssueAnswer[]>(
			deps,
			listPath({ direction: "asc", sort: "created", state: "open" }, page)
		);
		stored += await store(issues);
		for (const issue of issues) {
			seen.add(issue.number);
		}
		if (issues.length < PAGE) {
			whole = true;
			break;
		}
	}
	let removed = 0;
	if (whole) {
		const missing = await GithubIssueModel.find(
			{ number: { $nin: [...seen] }, state: "open" },
			{ number: 1 }
		)
			.limit(MAX_LOOKUPS)
			.lean<{ number: number }[]>();
		for (const { number } of missing) {
			// biome-ignore lint/performance/noAwaitInLoops: a few single reads, in order
			const issue = await readOne(deps, repo, number);
			if (issue) {
				stored += await store([issue]);
			} else {
				await GithubIssueModel.deleteOne({ number });
				removed += 1;
			}
		}
	}
	return { removed, stored, whole };
}

export interface GithubSyncResult {
	/** Every open issue was read in this run. */
	full: boolean;
	/** GitHub takes no calls before this (its hourly limit); null = all went well. */
	limitedUntil: string | null;
	off: boolean;
	removed: number;
	stored: number;
}

/** Brings the copy up to date and counts in `result` what it did. */
async function updateCopy(
	deps: IssueDeps,
	result: GithubSyncResult
): Promise<void> {
	const now = deps.now ?? new Date();
	const repo = issuesRepoOf(deps);
	const before = await GithubIssueSyncModel.findById(repo).lean();
	const since = before?.since
		? new Date(before.since.getTime() - OVERLAP_MS)
		: new Date(now.getTime() - FIRST_DAYS * DAY_MS);
	result.stored += await readChanges(deps, repo, since);
	const fullDue =
		!before?.fullAt || now.getTime() - before.fullAt.getTime() >= FULL_EVERY_MS;
	if (fullDue) {
		const all = await readAllOpen(deps, repo);
		result.full = all.whole;
		result.removed += all.removed;
		result.stored += all.stored;
		await GithubIssueModel.deleteMany({
			closedAt: { $lt: new Date(now.getTime() - KEEP_CLOSED_DAYS * DAY_MS) },
			state: "closed",
		});
	}
	if (deps.signal?.aborted) {
		// Cut off: the next run goes on, and the copy is not up to date yet.
		return;
	}
	const done = result.full ? { fullAt: now, syncedAt: now } : { syncedAt: now };
	await GithubIssueSyncModel.updateOne(
		{ _id: repo },
		{ $set: done },
		{ upsert: true }
	);
}

/** One run of the job. */
export async function syncGithubIssues(
	deps: IssueDeps = {}
): Promise<GithubSyncResult> {
	const result: GithubSyncResult = {
		full: false,
		limitedUntil: null,
		off: false,
		removed: 0,
		stored: 0,
	};
	if (!issueFilingEnabled(deps)) {
		return { ...result, off: true };
	}
	try {
		await updateCopy(deps, result);
	} catch (error) {
		if (!(error instanceof GithubLimitError)) {
			throw error;
		}
		// What was read is kept; the copy only stays older until then.
		result.limitedUntil = error.until.toISOString();
	}
	return result;
}

/** What the board says about the copy. */
export async function githubCopyState(deps: IssueDeps = {}) {
	const row = await GithubIssueSyncModel.findById(issuesRepoOf(deps), {
		syncedAt: 1,
	}).lean();
	return {
		enabled: issueFilingEnabled(deps),
		syncedAt: row?.syncedAt?.toISOString() ?? null,
	};
}
