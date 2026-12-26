// GitHub's REST API as the bug ticket filer (#972, ./github-issues.ts) and the
// staff board (#497, ../admin/board) use it: one repo, one token, JSON in and
// out, every failure an error without secrets.
//
// GitHub gives a token a number of calls an hour. Once it says they are used
// up, nothing more is asked until the time it names (#2196): each replica
// remembers that per token, and callers get a GithubLimitError at once.
import { ENV } from "../../env.server";

const API = "https://api.github.com";
export const ISSUES_REPO = "titantf/titan";
const FETCH_TIMEOUT_MS = 15_000;
/** Wait after a limit answer: GitHub's advice when it names no time, and at most. */
const LIMIT_MIN_MS = 60_000;
const LIMIT_MAX_MS = 61 * 60_000;
const RATE_LIMIT = /rate limit/i;

export interface IssueDeps {
	fetch?: typeof fetch;
	now?: Date;
	/** owner/name (tests); ISSUES_REPO by default. */
	repo?: string;
	signal?: AbortSignal;
	/** GITHUB_ISSUES_TOKEN by default; unset = filing is off. */
	token?: string;
}

const tokenOf = (deps: IssueDeps) => deps.token ?? ENV.GITHUB_ISSUES_TOKEN;
export const issuesRepoOf = (deps: IssueDeps) => deps.repo ?? ISSUES_REPO;

export const issueFilingEnabled = (deps: IssueDeps = {}): boolean =>
	Boolean(tokenOf(deps));

/** GitHub answered with an error (it did not take the post when 4xx). */
export class GithubError extends Error {
	readonly status: number;
	constructor(status: number, message: string) {
		super(message);
		this.status = status;
	}
}

/** The token's calls are used up; GitHub takes the next one at `until`. */
export class GithubLimitError extends GithubError {
	readonly until: Date;
	constructor(status: number, until: Date) {
		super(status, `GitHub's limit is used up until ${until.toISOString()}`);
		this.until = until;
	}
}

/** Per token, the last limit answer. */
const limits = new Map<string, { status: number; until: Date }>();

/** The limit this token is under now, or null. */
export function githubLimit(deps: IssueDeps = {}) {
	const limit = limits.get(tokenOf(deps) ?? "");
	const now = deps.now ?? new Date();
	return limit && limit.until > now ? limit : null;
}

/** When GitHub takes calls again, or null when the answer is no limit. */
function limitEnd(res: Response, detail: string, now: Date): Date | null {
	if (res.status !== 403 && res.status !== 429) {
		return null;
	}
	const seconds = Number(res.headers.get("retry-after"));
	const reset = Number(res.headers.get("x-ratelimit-reset"));
	const spent = res.headers.get("x-ratelimit-remaining") === "0";
	let wait = LIMIT_MIN_MS;
	if (seconds > 0) {
		wait = seconds * 1000;
	} else if (spent && reset > 0) {
		wait = reset * 1000 - now.getTime();
	} else if (!(spent || RATE_LIMIT.test(detail))) {
		return null;
	}
	return new Date(
		now.getTime() + Math.min(Math.max(wait, LIMIT_MIN_MS), LIMIT_MAX_MS)
	);
}

/** POST with a body, GET without one, unless `method` says otherwise. */
export async function github<T>(
	deps: IssueDeps,
	path: string,
	body?: Record<string, unknown>,
	method: "DELETE" | "GET" | "POST" = body ? "POST" : "GET"
): Promise<T> {
	const limit = githubLimit(deps);
	if (limit) {
		throw new GithubLimitError(limit.status, limit.until);
	}
	const doFetch = deps.fetch ?? fetch;
	const timeout = AbortSignal.timeout(FETCH_TIMEOUT_MS);
	const res = await doFetch(`${API}/repos/${issuesRepoOf(deps)}${path}`, {
		body: body ? JSON.stringify(body) : undefined,
		headers: {
			accept: "application/vnd.github+json",
			authorization: `Bearer ${tokenOf(deps)}`,
			"content-type": "application/json",
			"user-agent": "titan.tf",
			"x-github-api-version": "2022-11-28",
		},
		method,
		signal: deps.signal ? AbortSignal.any([deps.signal, timeout]) : timeout,
	});
	if (!res.ok) {
		// GitHub's message only (never the request, which holds the token).
		const detail = await res
			.json()
			.then((j) => (j as { message?: string } | null)?.message ?? "")
			.catch(() => "");
		const until = limitEnd(res, detail, deps.now ?? new Date());
		if (until) {
			limits.set(tokenOf(deps) ?? "", { status: res.status, until });
			throw new GithubLimitError(res.status, until);
		}
		const [where] = path.split("?");
		throw new GithubError(
			res.status,
			`GitHub ${res.status} on ${where} ${detail}`.trim()
		);
	}
	return (await res.json()) as T;
}
