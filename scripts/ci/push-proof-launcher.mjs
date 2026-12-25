// The released launcher on Windows, for the parts of push-proof.yml that need
// it (#1532, #2034): starts it on this run's site, signed in there, and asks
// Windows itself for its window, its notifications and a picture.
import { execFile, spawn } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { promisify } from "node:util";

import { browser, receiver, SITE, until } from "./push-proof-cdp.mjs";

const { APPDATA, LAUNCHER, SHOT_OUT } = process.env;
const LAUNCHER_PORT = 9222;
/**
 * The site for the launcher. Chrome is told that localhost is 127.0.0.1; the
 * launcher could take ::1, and the server would see two networks: two PCs.
 */
const LAUNCHER_SITE = SITE.replace("localhost", "127.0.0.1");
/** The id Windows knows the launcher by. */
export const LAUNCHER_ID = "tf.titan.desktop";
/** The launcher's first answer only says what is old; it asks every minute. */
const LAUNCHER_READY_MS = 90_000;

export const execute = promisify(execFile);
/** Windows PowerShell 5.1: the newer one can't read Windows' own classes. */
export async function windows(args, env = {}) {
	const { stdout } = await execute(
		"powershell.exe",
		[
			"-NoProfile",
			"-ExecutionPolicy",
			"Bypass",
			"-File",
			join(import.meta.dirname, "push-proof-windows.ps1"),
			...args,
		],
		{ env: { ...process.env, ...env }, windowsHide: true }
	);
	return stdout.trim();
}
export const shot = (name) => windows(["shot", join(SHOT_OUT, `${name}.png`)]);
export const toasts = async (app, title) =>
	Number(await windows(["toasts", app, title]));

export function start(program, args = []) {
	spawn(program, args, { detached: true, stdio: "ignore" }).unref();
}

/** The launcher players install, on this run's site and signed in there. */
export async function startLauncher() {
	const folder = join(APPDATA, LAUNCHER_ID);
	mkdirSync(folder, { recursive: true });
	writeFileSync(
		join(folder, "settings.json"),
		JSON.stringify({ siteUrl: LAUNCHER_SITE })
	);
	await windows(["credential"], {
		PROOF_CREDENTIAL: JSON.stringify({
			cookie: receiver.header,
			origin: LAUNCHER_SITE,
		}),
	});
	start(LAUNCHER);
	const launcher = browser(LAUNCHER_PORT);
	await until("the launcher", async () => (await launcher.pages()).length > 0);
	await sleep(LAUNCHER_READY_MS);
	return launcher;
}

export const launcherShows = (launcher, path) =>
	until(`the launcher on ${path}`, async () =>
		(await launcher.pages()).some(({ url }) => {
			const { hash, hostname } = new URL(url);
			return (
				hostname === "tauri.localhost" &&
				decodeURIComponent(hash).startsWith(`#site${path}`)
			);
		})
	);
