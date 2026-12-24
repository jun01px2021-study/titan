// The two chains of a launcher release (.github/workflows/desktop.yml, #1799):
// Windows never waits for a Mac, and nothing untested is signed.
import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { YAML } from "bun";
import { MAC_JOB, MAC_UPDATE_JOB } from "../release/mac-later";

const DESKTOP = join(import.meta.dir, "../../.github/workflows/desktop.yml");

interface Job {
	concurrency?: { group: string };
	env?: Record<string, unknown>;
	environment?: string;
	if?: string;
	name?: string;
	needs?: string | string[];
	"runs-on"?: string;
	steps?: unknown[];
}

const { jobs } = YAML.parse(readFileSync(DESKTOP, "utf8")) as {
	jobs: Record<string, Job>;
};
const jobOf = (id: string): Job => {
	const job = jobs[id];
	if (!job) {
		throw new Error(`desktop.yml has no job ${id}`);
	}
	return job;
};
const needsOf = (id: string) => [jobOf(id).needs ?? []].flat();

/** Every job that has to pass before `id` starts. */
function before(id: string): string[] {
	const found = needsOf(id).flatMap((one) => [one, ...before(one)]);
	return [...new Set(found)].sort();
}

test("Windows is signed and published without any Mac job", () => {
	expect(before("sign")).toEqual(["build", "test", "update"]);
	expect(before("publish")).toEqual(["build", "sign", "test", "update"]);
	for (const id of ["build", "update"]) {
		expect(jobOf(id)["runs-on"]).toBe("windows-latest");
	}
});

test("the Mac files are tested, and join a release that is out", () => {
	expect(needsOf("mac-update")).toEqual(["mac-build"]);
	expect(needsOf("mac-sign").sort()).toEqual(["mac-update", "publish"]);
	expect(needsOf("mac-publish")).toEqual(["mac-sign"]);
	// mac-later.ts looks for these names.
	expect(jobOf("mac-build").name).toBe(MAC_JOB);
	expect(jobOf("mac-update").name).toBe(MAC_UPDATE_JOB);
});

test("a job runs only when all it needs passed, and signs only a tag", () => {
	for (const id of Object.keys(jobs)) {
		const signs = id.endsWith("sign");
		expect([id, jobOf(id).if]).toEqual([
			id,
			signs ? "startsWith(github.ref, 'refs/tags/desktop-v')" : undefined,
		]);
	}
});

test("both chains run the same steps, and only the last two jobs hold a key", () => {
	for (const id of ["build", "update", "sign", "publish"]) {
		const mac = jobOf(`mac-${id}`);
		expect(mac.steps).toEqual(jobOf(id).steps);
		const environment = id === "sign" || id === "publish";
		for (const job of [jobOf(id), mac]) {
			expect(job.environment).toBe(environment ? "release" : undefined);
			expect(JSON.stringify(job).includes("secrets.")).toBe(environment);
		}
	}
	for (const id of ["publish", "mac-publish"]) {
		expect(jobOf(id).concurrency?.group).toBe("desktop-publish");
	}
	expect([jobOf("sign").env, jobOf("mac-sign").env]).toEqual([
		{ MAC: "false", UPDATER_KEY: "windows-x86_64", WANT: 3 },
		{ MAC: "true", UPDATER_KEY: "darwin-aarch64", WANT: 2 },
	]);
});
