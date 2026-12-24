// What every step of a map add is given and gives back (titantf/titan#1489).
import type { MapAddState } from "@hype/contracts/staff-map-adds";
import type { MapAddRow } from "@hype/db";

/** Staff retried the add again or removed it: this run stops writing. */
export class Superseded extends Error {
	override name = "Superseded";
}

/** The job is out of time: the next run goes on from here. */
export class Stopped extends Error {
	override name = "Stopped";
}

export interface MapAddRun {
	/** Throws `Superseded` or `Stopped`: ask before a change others see. */
	mayGoOn: () => Promise<void>;
	/** As last saved. */
	row: MapAddRow;
	/** Throws `Superseded` when another run took over. */
	save: (set: Record<string, unknown>) => Promise<void>;
	signal: AbortSignal;
}

export interface StepResult {
	message: string;
	state: Extract<MapAddState, "done" | "skipped" | "waiting">;
}

export type MapAddStepRun = (run: MapAddRun) => Promise<StepResult>;

export const done = (message: string): StepResult => ({
	message,
	state: "done",
});
export const skipped = (message: string): StepResult => ({
	message,
	state: "skipped",
});

/** `bytes`, until the job is out of time. */
export async function* whileAllowed(
	bytes: AsyncIterable<Uint8Array>,
	signal: AbortSignal
): AsyncGenerator<Uint8Array> {
	for await (const chunk of bytes) {
		if (signal.aborted) {
			throw new Stopped();
		}
		yield chunk;
	}
}

/** "1 server", "3 servers". */
export const countOf = (count: number, word: string): string =>
	`${count} ${word}${count === 1 ? "" : "s"}`;
