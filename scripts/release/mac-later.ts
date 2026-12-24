#!/usr/bin/env bun
/**
 * Builds the Mac launcher of a release that is out for Windows only
 * (.github/workflows/desktop-mac-later.yml, on every push to main and a timer).
 *
 * Free Mac machines are often short. A Mac job that never got one ends
 * cancelled after 15 minutes, with no machine and no step, and GitHub's note
 * "The job was not acquired by Runner of type hosted". When that happened to
 * the release's Mac build, or to the test of that build, this runs that one
 * job of the release's own run again, and with it what follows: the update
 * test, signing and publishing, which add the Mac files to the release
 * (scripts/release/mac-add.ts). It is the tag's own run, so the code, the
 * checks and the signing are the release's.
 *
 * Only the newest launcher, and only a job that never got a machine: a Mac
 * build that ran and failed needs somebody to look at it.
 *
 * Needs GH_TOKEN with `actions: write` and `checks: read`. `--dry` only says
 * what it would do.
 */
import { setTimeout as sleep } from "node:timers/promises";
import { semver } from "bun";
import { liveVersions, missesMac } from "./mac-live";

/** The names of the Mac chain's jobs in desktop.yml. */
export const MAC_JOB = "build (darwin-aarch64)";
export const MAC_UPDATE_JOB = "update (macos-latest, darwin-aarch64)";

const NO_MACHINE = "The job was not acquired by Runner";
const NOTE_TRIES = 4;
const NOTE_WAIT_MS = 5000;

/** The first release whose run can add a Mac build to a release that is out. */
const SINCE = "0.2.32";
/** GitHub runs a job again at most 50 times, and only for 30 days. */
const MOST_TRIES = 48;
/**
 * GitHub gives up on a job without a machine after about 15 minutes. The next
 * try waits 20 minutes, after 24 tries (about 14 hours) four hours.
 */
const QUICK_TRIES = 24;
const QUICK_WAIT_MS = 20 * 60 * 1000;
const SLOW_WAIT_MS = 4 * 60 * 60 * 1000;

export interface BuildJob {
	conclusion: string | null;
	id: number;
	name: string;
	runner_id: number | null;
	steps?: unknown[];
}

export interface ReleaseRun {
	id: number;
	run_attempt: number;
	status: string;
	updated_at: string;
}

/** Why the run is left alone for now; undefined when it may start again. */
export function waitReason(run: ReleaseRun, now: number): string | undefined {
	if (run.status !== "completed") {
		return "its run is still going";
	}
	if (run.run_attempt >= MOST_TRIES) {
		return `it was tried ${run.run_attempt} times: the next release has to bring it`;
	}
	const waited = now - Date.parse(run.updated_at);
	if (run.run_attempt >= QUICK_TRIES && waited < SLOW_WAIT_MS) {
		return `it was tried ${run.run_attempt} times: next try four hours after the last`;
	}
	if (waited < QUICK_WAIT_MS) {
		return "its last try ended less than 20 minutes ago";
	}
}

/** Cancelled before a machine took it: no machine, no step. */
const neverStarted = (job: BuildJob) =>
	job.conclusion === "cancelled" && !job.runner_id && !job.steps?.length;

type NotesOf = (job: BuildJob) => Promise<readonly string[]>;

/** True: GitHub gave up on the job because it had no machine for it. */
async function noMachine(job: BuildJob, notesOf: NotesOf): Promise<boolean> {
	return (
		neverStarted(job) &&
		(await notesOf(job)).some((note) => note.includes(NO_MACHINE))
	);
}

/** The Mac job of the run that never got a machine, if that is what it misses. */
export async function waitingMacJob(
	jobs: readonly BuildJob[],
	notesOf: NotesOf
): Promise<BuildJob | undefined> {
	for (const name of [MAC_JOB, MAC_UPDATE_JOB]) {
		const job = jobs.find((one) => one.name === name);
		if (job && (await noMachine(job, notesOf))) {
			return job;
		}
	}
}

async function github<T>(path: string, method = "GET"): Promise<T> {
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
async function readNotes(job: BuildJob): Promise<string[]> {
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

async function main(dry: boolean): Promise<string> {
	const live = await liveVersions();
	const { latest } = live;
	if (!missesMac(latest, live)) {
		return `Macs have the newest launcher, ${latest}`;
	}
	const missing = `Macs are on ${live.mac}, the newest launcher is ${latest}`;
	if (semver.order(latest, SINCE) < 0) {
		return `${missing}: its run can't add a Mac build, the next release brings it`;
	}
	const { workflow_runs: runs } = await github<{ workflow_runs: ReleaseRun[] }>(
		`actions/workflows/desktop.yml/runs?event=push&branch=desktop-v${latest}&per_page=1`
	);
	const [run] = runs;
	if (!run) {
		throw new Error(`no release run for desktop-v${latest}`);
	}
	const wait = waitReason(run, Date.now());
	if (wait) {
		return `${missing}: ${wait}`;
	}
	const { jobs } = await github<{ jobs: BuildJob[] }>(
		`actions/runs/${run.id}/jobs?per_page=100`
	);
	const job = await waitingMacJob(jobs, readNotes);
	if (!job) {
		return `::warning::${missing}, and not for want of a machine: look at run ${run.id}`;
	}
	if (!dry) {
		await github(`actions/jobs/${job.id}/rerun`, "POST");
	}
	return `${missing}: "${job.name}" of run ${run.id} starts again (try ${run.run_attempt + 1})`;
}

if (import.meta.main) {
	console.log(await main(process.argv.includes("--dry")));
}
