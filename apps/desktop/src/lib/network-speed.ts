// How fast the packs come in, how far they are and how long they still take
// (#1928): the sidebar's download card and the speeds on Downloads. The speed
// itself is measured in src-tauri/src/content/speed.rs, not while TF2 runs.
import { packSize, sizeText } from "./pack-look";
import { timeLeft } from "./time";
import type { PackView, ProgressEvent } from "./types";

/** Part of `Commands` in types.ts. */
export interface SpeedCommands {
	/** Sends about 4 MB to titan.tf; bytes per second (src-tauri/src/upload_test.rs). */
	test_upload_speed: { args: undefined; result: number };
}

export type ProgressByKey = Partial<Record<string, ProgressEvent>>;

/** One pack: its bytes that are here, those to come (null: not known) and all. */
function bytesOf(pack: PackView, event: ProgressEvent | undefined) {
	if (event && event.bytesTotal > 0 && event.phase !== "failed") {
		const { bytesDone: done, bytesTotal: total, phase } = event;
		const left = phase === "downloading" ? Math.max(0, total - done) : 0;
		return { done, left, total };
	}
	// An update's size is only known once it starts.
	const size = pack.status === "not_installed" ? packSize(pack) : null;
	return event?.phase === "installing"
		? { done: size ?? 0, left: 0, total: size ?? 0 }
		: { done: 0, left: size, total: size ?? 0 };
}

/** Bytes done and to do, for the packs that run and those that wait. */
export function totals(packs: readonly PackView[], progress: ProgressByKey) {
	let done = 0;
	let total = 0;
	let left: number | null = 0;
	for (const pack of packs) {
		const bytes = bytesOf(pack, progress[pack.key]);
		done += bytes.done;
		total += bytes.total;
		left = left === null || bytes.left === null ? null : left + bytes.left;
	}
	return { done, left, total };
}

/** Verify, which the player started: it counts files read here, not downloaded. */
const isChecked = (event: ProgressEvent | undefined) =>
	event?.phase === "verifying" && event.bytesTotal > 0;

export interface DownloadNow {
	/** 0 while it isn't known. */
	bytesPerSec: number;
	done: number;
	/** Null while the size of a pack that waits isn't known. */
	left: number | null;
	total: number;
}

/**
 * What downloads now, or null: `taken` are the packs that run or wait, and
 * `waiting` says that some wait, so nothing blinks between two packs. Mods from
 * GameBanana aren't in the pack list; their events count as they are.
 */
export function downloadNow(
	taken: readonly PackView[],
	progress: ProgressByKey,
	waiting = false
): DownloadNow | null {
	const events = Object.values(progress).filter(
		(event): event is ProgressEvent => event?.phase === "downloading"
	);
	if (events.length === 0 && !waiting) {
		return null;
	}
	const fetched = taken.filter((pack) => !isChecked(progress[pack.key]));
	const now = { bytesPerSec: 0, ...totals(fetched, progress) };
	for (const event of events) {
		now.bytesPerSec += event.bytesPerSec;
		if (!taken.some((pack) => pack.key === event.key)) {
			now.done += event.bytesDone;
			now.total += event.bytesTotal;
			if (now.left !== null) {
				now.left += Math.max(0, event.bytesTotal - event.bytesDone);
			}
		}
	}
	return now;
}

const MB = 1024 * 1024;

/** "24 MB a second"; one decimal under 10 MB, where it makes a difference. */
export function speedText(bytesPerSec: number): string {
	const mb = Math.round((bytesPerSec / MB) * 10) / 10;
	const size =
		bytesPerSec >= MB && mb < 10 ? `${mb} MB` : sizeText(bytesPerSec);
	return `${size} a second`;
}

/** "5 min left", or null while the size or the speed isn't known. */
export function leftText(
	{ bytesPerSec, left }: Pick<DownloadNow, "bytesPerSec" | "left">,
	now: number = Date.now()
): string | null {
	if (left === null || bytesPerSec <= 0) {
		return null;
	}
	const end = new Date(now + (left / bytesPerSec) * 1000);
	const time = timeLeft(end.toISOString(), now);
	return time && `${time} left`;
}

/** Whole percent, or null while nothing is known about the size. */
export const percentOf = ({
	done,
	total,
}: Pick<DownloadNow, "done" | "total">) =>
	total > 0 ? Math.min(100, Math.floor((done / total) * 100)) : null;

/** Under the bar in the sidebar: speed and time left, or how much is here. */
export function downloadLine(now: DownloadNow, playing: boolean): string {
	if (now.total <= 0) {
		return "Starting…";
	}
	const amount = `${sizeText(now.done)} of ${sizeText(now.total)}`;
	if (playing || now.bytesPerSec <= 0) {
		return amount;
	}
	const left = leftText(now);
	return left
		? `${speedText(now.bytesPerSec)} · ${left}`
		: speedText(now.bytesPerSec);
}
