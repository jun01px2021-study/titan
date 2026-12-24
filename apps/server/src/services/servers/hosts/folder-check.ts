// Before a folder on a server is moved or deleted (./files): the names of
// everything in it, so a file with keys or passwords never goes with it. Links
// are not followed. A folder too big to look through is refused.
import { baseName, isSecretHostPath } from "@hype/contracts/staff-server-hosts";

import { badRequest, HttpError } from "../../../lib/errors";
import { hostCall } from "./client";
import type { HostTarget } from "./targets";

const MAX_FOLDERS = 200;
/** Folders read at the same time. */
const AT_ONCE = 8;
/** The browser waits for this and for the change itself. */
const MAX_MS = 7000;

interface Named {
	name?: string;
	path?: string;
	type?: string;
}

const tooBig = () =>
	badRequest(
		"This folder is too big to check for files with keys or passwords. Do it in smaller parts."
	);

/** The folders right inside `dir`; 403 when it holds a file with secrets. */
async function foldersIn(target: HostTarget, dir: string): Promise<string[]> {
	const { entries = [] } = await hostCall<{ entries?: Named[] }>(
		target,
		"GET",
		"/files",
		{ query: { path: dir }, timeoutMs: MAX_MS }
	);
	const folders: string[] = [];
	for (const entry of entries) {
		const name = baseName(entry.name ?? entry.path ?? "");
		if (isSecretHostPath(name)) {
			throw new HttpError(
				403,
				"HIDDEN_PATH",
				"This folder holds files with keys or passwords and stays where it is"
			);
		}
		if (name && entry.type === "directory") {
			folders.push(`${dir}/${name}`);
		}
	}
	return folders;
}

/** Refuse when a file with keys or passwords is anywhere in these folders. */
export async function assertNoSecretsInside(
	target: HostTarget,
	folders: readonly string[]
): Promise<void> {
	const until = Date.now() + MAX_MS;
	const waiting = [...folders];
	let read = 0;
	while (waiting.length > 0) {
		const next = waiting.splice(0, AT_ONCE);
		read += next.length;
		if (read > MAX_FOLDERS || Date.now() > until) {
			throw tooBig();
		}
		// biome-ignore lint/performance/noAwaitInLoops: a few folders at a time, so the machine stays quick
		const found = await Promise.all(next.map((dir) => foldersIn(target, dir)));
		waiting.push(...found.flat());
	}
}
