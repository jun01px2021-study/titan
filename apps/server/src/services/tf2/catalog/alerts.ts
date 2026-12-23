// What staff hear of the TF2 item data job (#1404): new data that was
// refused or taken without a few entries, or a run that failed. The job runs every half hour, so the same
// trouble is told once in twelve hours, whichever replica saw it.

import type { Tf2DataFailed } from "@hype/contracts/tf2-items/data-api";

import { hitMongo } from "../../../lib/rate-limit";
import { logEvent } from "../../../lib/request-log";
import {
	alertStaff,
	DISCORD_COLORS,
	type StaffAlert,
} from "../../support/discord";

const REPEAT_AFTER_MS = 12 * 60 * 60_000;

let send: (alert: StaffAlert) => void = alertStaff;

/** TEST ONLY: where alerts go (undefined = Discord again). */
export function setTf2DataAlerts(
	next: ((alert: StaffAlert) => void) | undefined
): void {
	send = next ?? alertStaff;
}

async function firstInWindow(key: string): Promise<boolean> {
	try {
		const { count } = await hitMongo(`tf2-data.alert:${key}`, REPEAT_AFTER_MS);
		return count === 1;
	} catch {
		// Better told twice than not at all.
		return true;
	}
}

async function tell(
	key: string,
	title: string,
	description: string
): Promise<void> {
	if (await firstInWindow(key)) {
		send({ color: DISCORD_COLORS.closed, description, title });
	}
}

/** New item data was refused; the last good data goes on being served. */
export async function tellRefused(
	build: number | null,
	refused: readonly string[]
): Promise<void> {
	logEvent("warn", { action: "tf2_data.refused", build, refused });
	await tell(
		`refused:${build ?? "none"}`,
		"TF2 item data refused, the last good data stays",
		`Build ${build ?? "unknown"}: ${refused.join("; ")}`
	);
}

/** Entries one alert names. */
const MAX_NAMED = 10;

/** New item data is live, without the entries that were not as they must be. */
export async function tellLeftOut(
	build: number,
	leftOut: readonly string[]
): Promise<void> {
	logEvent("warn", { action: "tf2_data.left_out", build, leftOut });
	const more = leftOut.length - MAX_NAMED;
	const named = leftOut.slice(0, MAX_NAMED).join("; ");
	await tell(
		`left-out:${build}`,
		"TF2 item data updated, some items were left out",
		`Build ${build}: ${named}${more > 0 ? ` and ${more} more` : ""}. Everything else is live. After the fix, run the TF2 item data job with force.`
	);
}

/** The job could not finish. */
export async function tellFailed(failed: Tf2DataFailed): Promise<void> {
	const { message, runUrl, step } = failed;
	logEvent("warn", {
		action: "tf2_data.job_failed",
		reason: message,
		runUrl,
		step,
	});
	await tell(
		`failed:${step}`,
		"TF2 item data job failed",
		`${step}: ${runUrl} ${message}`
	);
}
