// A Mac build that missed its release (#1799): when its job starts again
// (mac-later.ts), what the run then does (mac-gate.ts) and how its files join
// the release that is out (mac-add.ts).
import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { LatestJson } from "../release/desktop-assets";
import { addedSums, withMac } from "../release/mac-add";
import {
	type BuildJob,
	lateUpdatePassed,
	MAC_JOB,
	MAC_UPDATE_JOB,
	updateMatrix,
	WINDOWS_JOB,
} from "../release/mac-gate";
import {
	type ReleaseRun,
	waitingMacJob,
	waitReason,
} from "../release/mac-later";
import { missesMac } from "../release/mac-live";
import {
	claimScratch,
	hex,
	latestOf,
	manifestOf,
	stageAll,
} from "./desktop-release-fixtures";

claimScratch();

const ORIGIN = "https://downloads.titan.tf";
const NO_MACHINE =
	"The job was not acquired by Runner of type hosted even after multiple attempts";
const HOUR_MS = 60 * 60 * 1000;

const job = (name: string, extra: Partial<BuildJob> = {}): BuildJob => ({
	conclusion: "success",
	id: 1,
	name,
	runner_id: 7,
	steps: [{}],
	...extra,
});
/** As GitHub reports a job no machine took (run 51451371614). */
const unstarted = (name: string) =>
	job(name, { conclusion: "cancelled", id: 2, runner_id: 0, steps: [] });

const waiting = async (jobs: BuildJob[], notes = [NO_MACHINE]) =>
	(await waitingMacJob(jobs, () => Promise.resolve(notes)))?.name;

test("only the newest launcher misses a Mac build, and only until Macs have it", () => {
	expect(missesMac("0.2.32", { latest: "0.2.32", mac: "0.2.28" })).toBe(true);
	expect(missesMac("0.2.32", { latest: "0.2.32", mac: "0.2.32" })).toBe(false);
	// Its own release: 0.2.31 is still live while 0.2.32 is built.
	expect(missesMac("0.2.32", { latest: "0.2.31", mac: "0.2.28" })).toBe(false);
	// A newer one is out: that one's Mac build is the one to get.
	expect(missesMac("0.2.31", { latest: "0.2.32", mac: "0.2.28" })).toBe(false);
	expect(missesMac("0.2.10", { latest: "0.2.10", mac: "0.2.9" })).toBe(true);
});

test("the Mac job that never got a machine starts again", async () => {
	const windows = job(WINDOWS_JOB);
	expect(await waiting([windows, unstarted(MAC_JOB)])).toBe(MAC_JOB);
	expect(
		await waiting([windows, job(MAC_JOB), unstarted(MAC_UPDATE_JOB)])
	).toBe(MAC_UPDATE_JOB);
});

test("a Mac job that ran, or that somebody cancelled, is left alone", async () => {
	const failed = { conclusion: "failure" };
	expect(await waiting([job(MAC_JOB, failed)])).toBeUndefined();
	expect(
		await waiting([job(MAC_JOB), job(MAC_UPDATE_JOB, failed)])
	).toBeUndefined();
	expect(await waiting([job(MAC_JOB), job(MAC_UPDATE_JOB)])).toBeUndefined();
	expect(
		await waiting([unstarted(MAC_JOB)], ["The run was canceled by someone."])
	).toBeUndefined();
});

test("tries are 20 minutes apart, then four hours, and end before GitHub's limit", () => {
	const now = Date.parse("2026-12-24T12:00:00Z");
	const reason = (run_attempt: number, hours: number, status = "completed") => {
		const updated_at = new Date(now - hours * HOUR_MS).toISOString();
		const run: ReleaseRun = { id: 1, run_attempt, status, updated_at };
		return waitReason(run, now);
	};
	expect(reason(1, 0.3)).toContain("20 minutes");
	expect(reason(1, 0.5)).toBeUndefined();
	expect(reason(1, 0.5, "in_progress")).toContain("still going");
	expect(reason(23, 0.5)).toBeUndefined();
	expect(reason(24, 3)).toContain("four hours");
	expect(reason(24, 4)).toBeUndefined();
	expect(reason(48, 9)).toContain("next release");
});

test("a later Mac build is tested alone, and has to pass", () => {
	const legs = (mac: boolean, late: boolean) =>
		updateMatrix(mac, late).include.map((leg) => leg.platform);
	expect(legs(true, true)).toEqual(["macos-latest"]);
	expect(legs(false, true)).toEqual([]);
	expect(() => lateUpdatePassed([job(MAC_UPDATE_JOB)])).not.toThrow();
	expect(() => lateUpdatePassed([unstarted(MAC_UPDATE_JOB)])).toThrow(
		"ended cancelled"
	);
	expect(() => lateUpdatePassed([])).toThrow("found 0");
});

const WINDOWS_FILES = {
	"Titan.Launcher_x64-setup.exe": "nsis",
	"Titan.Launcher_x64-setup.exe.sig": "sig-nsis",
};
const macFiles = (version: string) => ({
	"Titan Launcher.app.tar.gz": `tar ${version}`,
	"Titan Launcher.app.tar.gz.sig": `sig-tar ${version}`,
	"Titan.Launcher_aarch64.dmg": `dmg ${version}`,
	"Titan.Launcher_aarch64.dmg.sig": `sig-dmg ${version}`,
});
const sumsOf = (dir: string) =>
	readFileSync(join(dir, "release", "SHA256SUMS"), "utf8");

/**
 * 0.2.31 with a Mac build, 0.2.32 without, then the Mac files of 0.2.32.
 * Each test names its own folders: a release is only written to an empty one.
 */
function releases(name: string) {
	const before = stageAll(`${name}-before`, {
		"darwin-aarch64": macFiles("0.2.31"),
		"windows-x86_64": WINDOWS_FILES,
	});
	manifestOf(before, { baseUrl: ORIGIN, version: "0.2.31" });
	const windows = stageAll(`${name}-windows`, {
		"windows-x86_64": WINDOWS_FILES,
	});
	manifestOf(windows, {
		baseUrl: ORIGIN,
		liveFeed: latestOf(before),
		version: "0.2.32",
	});
	const mac = stageAll(`${name}-mac`, { "darwin-aarch64": macFiles("0.2.32") });
	manifestOf(mac, { baseUrl: ORIGIN, version: "0.2.32" });
	return { mac, windows };
}

test("the Mac files join the release, and its Windows part stays as it is", () => {
	const { mac, windows } = releases("later-join");
	const live = latestOf(windows);
	const latest = withMac(live, latestOf(mac));
	expect({ ...latest, platforms: null }).toEqual({ ...live, platforms: null });
	expect(Object.keys(latest.platforms).sort()).toEqual([
		"darwin-aarch64",
		"darwin-aarch64-app",
		"darwin-aarch64-dmg",
		"windows-x86_64",
		"windows-x86_64-nsis",
	]);
	for (const [key, entry] of Object.entries(latest.platforms)) {
		expect(entry.url).toContain("/releases/0.2.32/");
		if (key.startsWith("windows-")) {
			expect(entry).toEqual(live.platforms[key] as typeof entry);
		}
	}
	const feed = JSON.stringify(latest);
	const lines = addedSums(sumsOf(windows), sumsOf(mac), feed)
		.trim()
		.split("\n");
	expect(lines).toContain(`${hex(feed)}  latest.json`);
	expect(lines).toContain(`${hex("nsis")}  Titan.Launcher_x64-setup.exe`);
	expect(lines).toContain(`${hex("dmg 0.2.32")}  Titan.Launcher_aarch64.dmg`);
	const names = lines.map((line) => line.split("  ")[1]);
	expect(new Set(names).size).toBe(names.length);
});

test("nothing else can join a release", () => {
	const { mac, windows } = releases("later-refuse");
	const live = latestOf(windows);
	const added = latestOf(mac);
	const other: LatestJson = { ...added, version: "0.2.33" };
	expect(() => withMac(live, other)).toThrow("the live launcher is 0.2.32");
	expect(() => withMac(live, live)).toThrow("no others");
	expect(() => withMac(live, { ...added, platforms: {} })).toThrow("no others");
	expect(() => withMac(added, added)).toThrow("no Windows launcher");
	expect(() => addedSums(sumsOf(mac), sumsOf(mac), "{}")).toThrow(
		"already has"
	);
	expect(() => addedSums("<html>", sumsOf(mac), "{}")).toThrow("not a");
});
