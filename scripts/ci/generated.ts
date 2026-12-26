// Are the lists that are made from the game plugins (commands, server settings,
// ids; scripts/game/docs-gen.ts) up to date in a commit? Part of the pre-push
// check (precheck.ts): a plugin change without its new lists was the most
// common cause of a red Game / backend job, found minutes after the push.
//
// Asked of the commit, never of the shared folder: the files the generator
// reads go into a copy of their own in tmp. Takes about 7 seconds.
import { cpSync, mkdirSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { text as readAll } from "node:stream/consumers";
import { spawn } from "bun";

const ROOT = join(import.meta.dir, "..", "..");

/** What the generator reads and writes. A folder ends with a slash. */
const SOURCES = [
	"apps/fumadocs/content/docs/",
	"apps/server/src/services/servers/commands.generated.json",
	"apps/server/src/services/servers/rcon/titan-console.generated.json",
	"docs/game/",
	"docs/ops/",
	"game/",
	"package.json",
	"packages/contracts/src/",
	"packages/game-contract/",
	"scripts/",
];
/** Mission files: most of game/ by size, and in none of the lists. */
const MISSIONS = ".pop";
const STALE = /^(\S+) is out of date/;
// The copy has no node_modules: Bun takes the packages from its own cache.
const GENERATOR = [
	process.execPath,
	"--install=fallback",
	join("scripts", "game", "docs-gen.ts"),
];

/** Can a change to one of these files make a list go stale? */
export function touchesLists(paths: string[]): boolean {
	return paths.some(
		(path) =>
			(path.startsWith("game/") ||
				path.startsWith("scripts/game/") ||
				path.startsWith("packages/game-contract/src/") ||
				path.startsWith("docs/game/") ||
				path.includes(".generated.") ||
				path === "docs/ops/staff-commands.md" ||
				path === "apps/fumadocs/content/docs/commands.mdx" ||
				path.startsWith("apps/fumadocs/content/docs/developer/")) &&
			!path.endsWith(MISSIONS)
	);
}

/** The files that `docs-gen.ts --check` names. */
export function staleIn(output: string): string[] {
	return output
		.split("\n")
		.map((line) => STALE.exec(line)?.[1] ?? "")
		.filter((path) => path !== "");
}

async function run(cmd: string[], cwd: string, env = process.env) {
	const child = spawn(cmd, { cwd, env, stderr: "pipe", stdout: "ignore" });
	const [errors, code] = await Promise.all([
		readAll(child.stderr),
		child.exited,
	]);
	return { code, errors };
}

/**
 * The lists that are out of date in a commit, or null when the generator did
 * not get that far. With `into`, the right version of each is written there.
 */
export async function staleLists(
	commit: string,
	into?: string
): Promise<string[] | null> {
	const copy = join(ROOT, "tmp", `lists-${process.pid}-${commit.slice(0, 12)}`);
	mkdirSync(copy, { recursive: true });
	try {
		// With an index of its own, so nothing in the shared folder changes.
		const taken = await run(
			[
				"git",
				"-c",
				"core.autocrlf=false",
				"-c",
				"checkout.workers=8",
				`--work-tree=${copy}`,
				"checkout",
				"--quiet",
				commit,
				"--",
				...SOURCES,
				`:(exclude)*${MISSIONS}`,
			],
			ROOT,
			{ ...process.env, GIT_INDEX_FILE: join(copy, ".index") }
		);
		if (taken.code !== 0) {
			console.error(taken.errors);
			return null;
		}
		const check = await run([...GENERATOR, "--check"], copy);
		const stale = staleIn(check.errors);
		if (check.code !== 0 && stale.length === 0) {
			console.error(check.errors);
			return null;
		}
		if (into && stale.length > 0) {
			await run(GENERATOR, copy);
			for (const path of stale) {
				mkdirSync(dirname(join(into, path)), { recursive: true });
				cpSync(join(copy, path), join(into, path));
			}
		}
		return stale;
	} finally {
		rmSync(copy, { force: true, recursive: true });
	}
}

/**
 * Whether a push may go on. A list that was already out of date before it is
 * somebody else's, and a generator that stops is for CI to judge: only noted.
 */
export async function listsCheck(span: {
	from: string;
	to: string;
}): Promise<boolean> {
	const into = join("tmp", "lists", span.to.slice(0, 12));
	const stale = await staleLists(span.to, join(ROOT, into));
	if (stale === null) {
		console.log("note: the generated lists could not be checked; CI does.");
		return true;
	}
	if (stale.length === 0) {
		return true;
	}
	const before = new Set(await staleLists(span.from));
	const mine = stale.filter((path) => !before.has(path));
	if (mine.length === 0) {
		console.log(`note: already out of date on main: ${stale.join(", ")}`);
		return true;
	}
	console.error(
		`These lists are made from the files you changed and are out of date:\n${mine.map((path) => `  ${path}`).join("\n")}\nThe right ones are in ${into.replaceAll("\\", "/")}: add them to your commit.`
	);
	return false;
}
