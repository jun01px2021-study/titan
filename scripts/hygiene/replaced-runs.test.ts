// On main only the newest waiting push of a workflow runs. What the replaced
// runs would have checked must be checked by the next one (scripts/ci/replaced.ts, #991).
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { YAML } from "bun";

import {
	type Job,
	LOOKED_STEP,
	lastPassed,
	pushesToCheck,
	type Run,
} from "../ci/replaced";

const NOT_ON_MAIN = /^false$|^\$\{\{ github\.ref != 'refs\/heads\/main' \}\}$/;
const workflow = (name: string): string =>
	readFileSync(
		join(import.meta.dir, "..", "..", ".github", "workflows", name),
		"utf8"
	);

let id = 0;
const run = (head_sha: string, conclusion: string | null, more = {}): Run => {
	id += 1;
	return {
		conclusion,
		event: "push",
		head_branch: "main",
		head_sha,
		id,
		run_attempt: 1,
		status: conclusion ? "completed" : "queued",
		...more,
	};
};

const job = (name: string, conclusion: string): Job => ({ conclusion, name });
const GAME_OK = [
	job("Game / plugins", "success"),
	job("Game / soak", "success"),
];
const DESKTOP_OK = [job("Desktop / ui-e2e", "success")];
const SKIPPED = {
	desktop: job("Desktop", "skipped"),
	game: job("Game", "skipped"),
};
/** Jobs by commit; a lookup of any other run fails the test. */
const jobs = (byCommit: Record<string, Job[]>) => (of: Run) => {
	const found = byCommit[of.head_sha];
	return found
		? Promise.resolve(found)
		: Promise.reject(new Error(`unexpected lookup of ${of.head_sha}`));
};

describe("suites: the last commit where each suite passed", () => {
	test("a replaced run does not move it, so its change is still tested", async () => {
		const runs = [
			run("now", null),
			run("replaced-game-change", "cancelled"),
			run("desktop-only", "success"),
			run("game-only", "success"),
		];
		expect(
			await lastPassed(
				runs,
				jobs({
					"desktop-only": [SKIPPED.game, ...DESKTOP_OK],
					"game-only": [...GAME_OK, SKIPPED.desktop],
				})
			)
		).toEqual({ desktop: "desktop-only", game: "game-only" });
	});

	test("a failed or cancelled job does not count, the other suite of that run does", async () => {
		const runs = [run("red", "failure"), run("green", "success")];
		for (const bad of ["failure", "cancelled", "skipped"]) {
			const red = [...DESKTOP_OK, ...GAME_OK, job("Game / backend", bad)];
			expect(await lastPassed(runs, jobs({ green: GAME_OK, red }))).toEqual({
				desktop: "red",
				game: "green",
			});
		}
	});

	test("pull requests, forks and second tries of a red run do not count", async () => {
		const runs = [
			run("pr", "success", { event: "pull_request" }),
			run("branch", "success", { head_branch: "topic" }),
			run("again", "failure", { run_attempt: 2 }),
		];
		expect(await lastPassed(runs, jobs({}))).toEqual({ desktop: "", game: "" });
	});
});

describe("undone work: every push since the last look", () => {
	const line = ["e", "d2", "d1", "c", "b", "a"];

	test("replaced pushes are looked at one by one, oldest first", async () => {
		const runs = [
			run("e", null),
			run("d2", "cancelled"),
			run("c", "cancelled"),
			run("b", "success"),
			run("a", "success"),
		];
		expect(await pushesToCheck({ before: "d2", line, runs }, jobs({}))).toEqual(
			[
				["b", "c"],
				["c", "d2"],
				["d2", "e"],
			]
		);
	});

	test("a red run that looked at all is not repeated, one that broke off is", async () => {
		const runs = [run("e", null), run("d2", "failure"), run("b", "success")];
		const looked = (conclusion: string): Job => ({
			conclusion: "failure",
			name: "Undoes no recent work",
			steps: [{ conclusion, name: LOOKED_STEP }],
		});
		expect(
			await pushesToCheck(
				{ before: "d2", line, runs },
				jobs({ d2: [looked("success")] })
			)
		).toEqual([["d2", "e"]]);
		expect(
			await pushesToCheck(
				{ before: "d2", line, runs },
				jobs({ d2: [looked("skipped")] })
			)
		).toEqual([
			["b", "d2"],
			["d2", "e"],
		]);
	});

	test("without older runs it looks at its own push", async () => {
		expect(
			await pushesToCheck({ before: "d2", line, runs: [] }, jobs({}))
		).toEqual([["d2", "e"]]);
	});

	test("the workflow has the step that marks a finished look", () => {
		expect(workflow("undo-check.yml")).toContain(`- name: ${LOOKED_STEP}\n`);
	});
});

test("on main a started run finishes and the newest waiting push runs next", () => {
	for (const name of [
		"ci.yml",
		"plugin-release.yml",
		"suites.yml",
		"undo-check.yml",
	]) {
		const { concurrency } = YAML.parse(workflow(name)) as {
			concurrency?: { "cancel-in-progress": boolean | string; group: string };
		};
		expect(concurrency?.group, name).toContain("github.ref");
		expect(String(concurrency?.["cancel-in-progress"]), name).toMatch(
			NOT_ON_MAIN
		);
	}
});
