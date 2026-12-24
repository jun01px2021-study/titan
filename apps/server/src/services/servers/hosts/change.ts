// How a change to a server's machine is run and logged (../hosts.ts). The
// staff log must also have a row when the machine gave no clear answer: the
// change may have been made. A slow one (a restart, a restore, a big delete)
// does not hold the browser: it goes on here, and a late failure is logged too.
import type { HostChange } from "@hype/contracts/staff-server-hosts";

import { errorMessage, isDomainError } from "../../../lib/errors";
import { logEvent } from "../../../lib/request-log";
import type { LogHost } from "../hosts";

/** How long a request waits before it answers "still working on it". */
export const hostWait = { ms: 10_000 };

const NO_ANSWER = "the machine gave no clear answer, check it";
const STILL_BUSY = "the machine is still working on it";

/** A clear "no" from us or the panel: nothing was changed. */
const isRefusal = (error: unknown): boolean =>
	isDomainError(error) && error.status < 500;

type End = { error: unknown; ok: false } | { ok: true; value: unknown };

const endOf = (call: Promise<unknown>): Promise<End> =>
	call.then(
		(value): End => ({ ok: true, value }),
		(error: unknown): End => ({ error, ok: false })
	);

async function logFailure(
	log: LogHost,
	action: string,
	error: unknown
): Promise<void> {
	if (!isRefusal(error)) {
		await log(`${action} (${NO_ANSWER})`);
	}
}

/** Run one quick change and log it, also when it is unclear if it was made. */
export async function runLogged<T>(
	log: LogHost,
	action: string,
	run: () => Promise<T>
): Promise<T> {
	let value: T;
	try {
		value = await run();
	} catch (error) {
		await logFailure(log, action, error);
		throw error;
	}
	await log(action);
	return value;
}

/** The end or, when it takes longer than `hostWait`, null. */
async function endInTime(end: Promise<End>): Promise<End | null> {
	let timer: ReturnType<typeof setTimeout> | undefined;
	const late = new Promise<null>((resolve) => {
		timer = setTimeout(() => resolve(null), hostWait.ms);
	});
	try {
		return await Promise.race([end, late]);
	} finally {
		clearTimeout(timer);
	}
}

/** Alchemy answers a power action at once and says it waits in line. */
const isQueued = (value: unknown): boolean =>
	(value as { queued?: unknown } | null)?.queued === true;

async function logLateEnd(
	log: LogHost,
	action: string,
	late: Promise<End>
): Promise<void> {
	const end = await late;
	if (!end.ok) {
		await log(
			isRefusal(end.error)
				? `${action} (failed: ${errorMessage(end.error)})`
				: `${action} (${NO_ANSWER})`
		);
	}
}

/**
 * Run a change that may take minutes. Answers when it is done, or after
 * `hostWait` with `pending`; it then goes on and a late failure is logged.
 */
export async function runChange(
	log: LogHost,
	action: string,
	run: () => Promise<unknown>
): Promise<HostChange> {
	const running = endOf(run());
	const end = await endInTime(running);
	if (end === null) {
		await log(`${action} (${STILL_BUSY})`);
		logLateEnd(log, action, running).catch((error: unknown) => {
			logEvent("error", { action: "server-hosts.late-log-failed" }, error);
		});
		return { ok: true, pending: true };
	}
	if (!end.ok) {
		await logFailure(log, action, end.error);
		throw end.error;
	}
	const pending = isQueued(end.value);
	await log(pending ? `${action} (${STILL_BUSY})` : action);
	return { ok: true, pending };
}
