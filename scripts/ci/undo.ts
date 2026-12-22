#!/usr/bin/env bun
// Refuses a push that silently undoes recent work on main (#1412). It happens
// when a commit is built from an older tree and put on the newest main: every
// file somebody changed in between goes back to its old version.
//
// A file counts as undone when the push gives it back exactly the version it
// had before one of the last commits on main; a file one of them added and the
// push deletes is the same case. On purpose is fine: name the commit in the
// message, `Reverts: <sha>` (git's own "This reverts commit <sha>" counts too).
//
// Only file ids are compared, never contents, so it takes a few seconds. It
// runs in the pre-push check (precheck.ts) and, for pushes that skip the hook,
// on GitHub (.github/workflows/undo-check.yml).
//
//   bun scripts/ci/undo.ts <main before the push> <pushed commit>
import { join } from "node:path";
import { spawn } from "bun";

const ROOT = join(import.meta.dir, "..", "..");
/** How many commits on main are looked at. */
const WINDOW = 50;
const FILES_SHOWN = 5;
const COMMIT = /^commit ([0-9a-f]{40}) (.*)$/;
const CHANGE = /^:\d+ \d+ ([0-9a-f]+) ([0-9a-f]+) [A-Z]\d*\t(.+)$/;
const REVERTS = /^Reverts:(.*)$|This reverts commit ([0-9a-f]+)/gim;
const SHA = /\b[0-9a-f]{7,40}\b/g;
const RAW = ["--raw", "--no-abbrev", "--no-renames"];

export interface FileChange {
	/** File id after the change; all zeros: the file is gone. */
	after: string;
	/** File id before the change; all zeros: the file is new. */
	before: string;
	path: string;
}

export interface MainCommit {
	changes: FileChange[];
	sha: string;
	subject: string;
}

export interface UndoneCommit {
	files: string[];
	sha: string;
	subject: string;
}

/** `git diff --raw` lines. */
export function parseChanges(raw: string): FileChange[] {
	return raw.split("\n").flatMap((line) => {
		const [, before, after, path] = CHANGE.exec(line) ?? [];
		return before && after && path ? [{ after, before, path }] : [];
	});
}

/** `git log --raw --format="commit %H %s"`, newest first. */
export function parseHistory(raw: string): MainCommit[] {
	const commits: MainCommit[] = [];
	for (const line of raw.split("\n")) {
		const [, sha, subject = ""] = COMMIT.exec(line) ?? [];
		if (sha) {
			commits.push({ changes: [], sha, subject });
		} else {
			commits.at(-1)?.changes.push(...parseChanges(line));
		}
	}
	return commits;
}

/** The commits a message says it undoes on purpose. */
const namedReverts = (messages: string): string[] =>
	[...messages.matchAll(REVERTS)].flatMap(
		(match) => (match[1] ?? match[2] ?? "").toLowerCase().match(SHA) ?? []
	);

/**
 * Commits on main (`history`, newest first) that `pushed` undoes and
 * `messages` does not name. A file that goes back several versions undoes
 * every commit that changed it since.
 */
export function findUndone(
	pushed: FileChange[],
	history: MainCommit[],
	messages: string
): UndoneCommit[] {
	const named = namedReverts(messages);
	const target = new Map(pushed.map(({ after, path }) => [path, after]));
	const files = new Map<string, string[]>();
	for (const [path, after] of target) {
		const touched = history.flatMap(({ changes, sha }) =>
			changes
				.filter((change) => change.path === path)
				.map(({ before }) => ({ before, sha }))
		);
		const back = touched.findIndex(({ before }) => before === after);
		for (const { sha } of touched.slice(0, back + 1)) {
			files.set(sha, [...(files.get(sha) ?? []), path]);
		}
	}
	return history
		.filter(({ sha }) => !named.some((name) => sha.startsWith(name)))
		.flatMap(({ sha, subject }) => {
			const undone = files.get(sha);
			return undone ? [{ files: undone, sha, subject }] : [];
		});
}

/** What to tell the person who pushes. */
export function undoMessage(undone: UndoneCommit[]): string {
	const list = undone.map(({ files, sha, subject }) => {
		const more = files.length - FILES_SHOWN;
		return [
			`  ${sha.slice(0, 10)} ${subject}`,
			...files.slice(0, FILES_SHOWN).map((path) => `    ${path}`),
			...(more > 0 ? [`    and ${more} more`] : []),
		].join("\n");
	});
	return [
		"This push puts files back to how they were before these commits on main:",
		...list,
		"",
		"Most likely it was built from an older tree. Build it again on the new main:",
		"  1. git fetch origin main",
		"  2. start from the tree of origin/main and add only the files you changed",
		"  3. git diff --stat origin/main <your commit> must list only those files",
		"If you undo them on purpose, say so in the commit message:",
		...undone.map(({ sha }) => `  Reverts: ${sha.slice(0, 10)}`),
	].join("\n");
}

async function git(args: string[]): Promise<string> {
	const run = spawn(["git", ...args], { cwd: ROOT, stderr: "pipe" });
	const [out, problem, code] = await Promise.all([
		new Response(run.stdout).text(),
		new Response(run.stderr).text(),
		run.exited,
	]);
	if (code !== 0) {
		throw new Error(`git ${args[0]}: ${problem.trim()}`);
	}
	return out;
}

/** The commits on main at `from` that a push of `to` undoes. */
export async function undoneByPush(
	from: string,
	to: string
): Promise<UndoneCommit[]> {
	// At the same time: starting git is the slow part on Windows.
	const [pushed, history, messages] = await Promise.all([
		git(["diff", ...RAW, from, to]),
		git([
			"log",
			`-${WINDOW}`,
			"--first-parent",
			...RAW,
			"--format=commit %H %s",
			from,
		]),
		git(["log", "--format=%B", `${from}..${to}`]),
	]);
	return findUndone(parseChanges(pushed), parseHistory(history), messages);
}

if (import.meta.main) {
	const [from, to] = process.argv.slice(2);
	if (!(from && to)) {
		console.error("usage: bun scripts/ci/undo.ts <main before> <commit>");
		process.exit(2);
	}
	const undone = await undoneByPush(from, to);
	if (undone.length > 0) {
		console.error(undoMessage(undone));
		process.exit(1);
	}
	console.log("ok: undoes no recent commit on main");
}
