#!/usr/bin/env bun
/**
 * Which systems a launcher release has (the gate job of
 * .github/workflows/desktop.yml), read from the run's own build jobs.
 *
 * Free Mac machines are often short. A Mac job that never got one ends
 * cancelled after 15 minutes, with no machine and no step, and GitHub's note
 * "The job was not acquired by Runner of type hosted". Only that lets the
 * release go on with Windows alone. A Mac build that ran and failed, one that
 * somebody cancelled and a missing job all stop the release, as does every
 * Windows build that did not pass.
 *
 * When the release is already out for Windows, the run was started again for
 * its Mac build (scripts/release/mac-later.ts): `late`. Then only the Mac
 * files are tested, signed and added, and without a machine nothing is left
 * to do this time.
 *
 * Writes `mac` and `late` (true or false) and `matrix` (the update job's,
 * empty when there is nothing to test) to GITHUB_OUTPUT. Needs GH_TOKEN with
 * `actions: read` and `checks: read`, and DOWNLOADS_ORIGIN.
 *
 * `--updates` is the sign job's check of the update tests, by the same rule:
 * a test that ran out of time also ends cancelled, so the job's result alone
 * cannot tell it from a Mac test that never got a machine. A later Mac build
 * (LATE=true) is in no hurry: it waits for a Mac test that passed.
 */
import { appendFileSync } from "node:fs";
import { setTimeout as sleep } from "node:timers/promises";
import { liveVersions, missesMac } from "./mac-live";

export interface BuildJob {
	conclusion: string | null;
	id: number;
	name: string;
	runner_id: number | null;
	steps?: unknown[];
}

export const WINDOWS_JOB = "build (windows-x86_64)";
export const MAC_JOB = "build (darwin-aarch64)";
export const WINDOWS_UPDATE_JOB = "update (windows-latest, windows-x86_64)";
export const MAC_UPDATE_JOB = "update (macos-latest, darwin-aarch64)";

const NO_MACHINE = "The job was not acquired by Runner";
const NOTE_TRIES = 4;
const NOTE_WAIT_MS = 5000;

const WINDOWS = { platform: "windows-latest", "updater-key": "windows-x86_64" };
const MAC = { platform: "macos-latest", "updater-key": "darwin-aarch64" };

/** The run's one job of that name. */
function jobNamed(jobs: readonly BuildJob[], name: string): BuildJob {
	const found = jobs.filter((job) => job.name === name);
	if (found.length !== 1 || !found[0]) {
		throw new Error(`expected one job "${name}", found ${found.length}`);
	}
	return found[0];
}

/** Cancelled before a machine took it: no machine, no step. */
const neverStarted = (job: BuildJob) =>
	job.conclusion === "cancelled" && !job.runner_id && !job.steps?.length;

export type NotesOf = (job: BuildJob) => Promise<readonly string[]>;

/** True: GitHub gave up on the job because it had no machine for it. */
export async function noMachine(
	job: BuildJob,
	notesOf: NotesOf
): Promise<boolean> {
	return (
		neverStarted(job) &&
		(await notesOf(job)).some((note) => note.includes(NO_MACHINE))
	);
}

/** True: passed. False: the Mac job never got a machine. Else throws. */
async function macPassed(
	mac: BuildJob,
	notesOf: NotesOf,
	what: string
): Promise<boolean> {
	if (mac.conclusion === "success") {
		return true;
	}
	if (await noMachine(mac, notesOf)) {
		return false;
	}
	throw new Error(`the Mac ${what} ended ${mac.conclusion}`);
}

/**
 * True: the release has a Mac build. False: the Mac job never got a machine.
 * Anything else throws. `notesOf` reads GitHub's notes on a job.
 */
export async function hasMacBuild(
	jobs: readonly BuildJob[],
	notesOf: NotesOf
): Promise<boolean> {
	const windows = jobNamed(jobs, WINDOWS_JOB);
	if (windows.conclusion !== "success") {
		throw new Error(`the Windows build ended ${windows.conclusion}`);
	}
	return await macPassed(jobNamed(jobs, MAC_JOB), notesOf, "build");
}

/**
 * Throws unless the Windows update test passed, and with a Mac build the Mac
 * one passed or never got a machine. True: every test passed.
 */
export async function updatesPassed(
	jobs: readonly BuildJob[],
	mac: boolean,
	notesOf: NotesOf
): Promise<boolean> {
	const windows = jobNamed(jobs, WINDOWS_UPDATE_JOB);
	if (windows.conclusion !== "success") {
		throw new Error(`the Windows update test ended ${windows.conclusion}`);
	}
	if (!mac) {
		return true;
	}
	return await macPassed(
		jobNamed(jobs, MAC_UPDATE_JOB),
		notesOf,
		"update test"
	);
}

/** Throws unless the update test of a later Mac build passed. */
export function lateUpdatePassed(jobs: readonly BuildJob[]): void {
	const mac = jobNamed(jobs, MAC_UPDATE_JOB);
	if (mac.conclusion !== "success") {
		throw new Error(`the Mac update test ended ${mac.conclusion}`);
	}
}

/**
 * The update job's matrix: the systems that have a build. A later Mac build
 * is tested alone, as the Windows files are out already.
 */
export const updateMatrix = (mac: boolean, late = false) => ({
	include: [...(late ? [] : [WINDOWS]), ...(mac ? [MAC] : [])],
});

const RELEASE_TAG = /^refs\/tags\/desktop-v(?<version>.+)$/u;

/** True: this tag's release is out, and Macs don't have it yet. */
async function isLate(): Promise<boolean> {
	const version = RELEASE_TAG.exec(process.env.GITHUB_REF ?? "")?.groups
		?.version;
	return version !== undefined && missesMac(version, await liveVersions());
}

export async function github<T>(path: string, method = "GET"): Promise<T> {
	const { GH_TOKEN, GITHUB_API_URL, GITHUB_REPOSITORY } = process.env;
	const response = await fetch(
		`${GITHUB_API_URL}/repos/${GITHUB_REPOSITORY}/${path}`,
		{ headers: { authorization: `Bearer ${GH_TOKEN}` }, method }
	);
	if (!response.ok) {
		throw new Error(`GitHub answered ${response.status} for ${path}`);
	}
	return (await response.json()) as T;
}

/** GitHub may write the note a moment after the job ends. */
export async function readNotes(job: BuildJob): Promise<string[]> {
	for (let tried = 1; ; tried += 1) {
		const notes = await github<{ message: string | null }[]>(
			`check-runs/${job.id}/annotations`
		);
		if (notes.length > 0 || tried === NOTE_TRIES) {
			return notes.map(({ message }) => message ?? "");
		}
		await sleep(NOTE_WAIT_MS);
	}
}

const runJobs = async () =>
	(
		await github<{ jobs: BuildJob[] }>(
			`actions/runs/${process.env.GITHUB_RUN_ID}/jobs?per_page=100`
		)
	).jobs;

if (import.meta.main && process.argv.includes("--updates")) {
	const jobs = await runJobs();
	const mac = process.env.MAC === "true";
	if (process.env.LATE === "true") {
		lateUpdatePassed(jobs);
	} else if (!(await updatesPassed(jobs, mac, readNotes))) {
		console.log(
			"::warning::GitHub had no free Mac machine for the update test: the Mac build goes out without it"
		);
	}
} else if (import.meta.main) {
	const jobs = await runJobs();
	const mac = await hasMacBuild(jobs, readNotes);
	const late = await isLate();
	if (!mac) {
		console.log(
			"::warning::GitHub had no free Mac machine: this release is Windows only until its Mac build is added later"
		);
	}
	const matrix = updateMatrix(mac, late);
	appendFileSync(
		process.env.GITHUB_OUTPUT ?? "/dev/stdout",
		`mac=${mac}\nlate=${late}\nmatrix=${matrix.include.length > 0 ? JSON.stringify(matrix) : ""}\n`
	);
}
