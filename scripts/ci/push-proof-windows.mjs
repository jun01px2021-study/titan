// The Windows half of push-proof.yml (#1532). First the installed Chrome with
// the site's tab closed, then the released launcher minimized with Chrome
// still open: each shows one real Windows notification, and a real mouse click
// on it opens the thread.
import { mkdirSync } from "node:fs";
import { setTimeout as sleep } from "node:timers/promises";

import {
	browser,
	exactlyOne,
	opened,
	prove,
	proven,
	readAll,
	reply,
	SITE,
	startThread,
	TITLE,
	turnOn,
	until,
} from "./push-proof-cdp.mjs";
import {
	execute,
	LAUNCHER_ID,
	launcherShows,
	shot,
	start,
	startLauncher,
	toasts,
	windows,
} from "./push-proof-launcher.mjs";

const { CHROME, SHOT_OUT } = process.env;
const CHROME_PORT = 9333;
/** The id Windows knows Chrome by. */
const CHROME_ID = "Chrome";
/** Clicks that failed: the run goes on, and ends red with all of them. */
const missed = [];
async function clicking(name, run) {
	try {
		await run();
	} catch (error) {
		missed.push(`${name}: ${error.message}`);
		await shot(`${name}-failed`).catch(() => undefined);
	}
}

async function closedTab(chrome, thread) {
	await readAll();
	await turnOn(chrome, { look: () => shot("windows-1-turned-on") });
	await reply(thread, "Answer while the tab is closed.");
	// The picture first: a toast leaves the screen by itself.
	await until(
		"Chrome's notification",
		async () => (await toasts(CHROME_ID, TITLE)) > 0,
		120
	);
	await shot("windows-2-tab-closed");
	await exactlyOne("Chrome's notification", () => toasts(CHROME_ID, TITLE));
	proven("Windows, Chrome: one notification with the site's tab closed");
	await clicking("windows-3-clicked", async () => {
		const where = await windows(["click", TITLE]);
		await opened(chrome, thread.page);
		await sleep(4000);
		await shot("windows-3-clicked");
		proven(`Windows, Chrome: a click on it (${where}) opened the thread`);
	});
	await windows(["clear", CHROME_ID]);
	await until(
		"Chrome's notification taken away",
		async () => (await toasts(CHROME_ID, TITLE)) === 0
	);
}

/** Whether the server sees the launcher running next to this Chrome. */
async function besideChrome() {
	const ask = `
		const site = db.getSiblingDB("hype_e2e");
		const chrome = site.web_push_subscriptions.distinct("network");
		const launchers = site.launcher_presence.distinct("network");
		const same = launchers.filter((one) => chrome.includes(one));
		print(launchers.length, "launcher,", chrome.length, "Chrome,", same.length, "the same");`;
	const { stdout } = await execute("mongosh", [
		"--quiet",
		"--norc",
		"mongodb://127.0.0.1:27017/?directConnection=true",
		"--eval",
		ask,
	]);
	return stdout.trim();
}

async function minimizedLauncher(chrome, thread) {
	for (const page of await chrome.pages()) {
		if (page.url.startsWith(SITE)) {
			await chrome.close(page);
		}
	}
	const launcher = await startLauncher();
	await shot("windows-4-launcher");
	if ((await windows(["minimize"])) !== "True") {
		throw new Error("the launcher did not minimize");
	}
	console.log(
		`before the reply: ${await besideChrome().catch(() => "unknown")}`
	);
	await reply(thread, "Answer while the launcher is minimized.");
	await until(
		"the launcher's notification",
		async () => (await toasts(LAUNCHER_ID, TITLE)) > 0,
		180
	);
	await shot("windows-5-launcher-minimized");
	await exactlyOne("the launcher's notification", () =>
		toasts(LAUNCHER_ID, TITLE)
	);
	if ((await windows(["minimized"])) !== "True") {
		throw new Error("the launcher did not stay minimized");
	}
	proven("Windows, launcher: one notification while it is minimized");
	if ((await toasts(CHROME_ID, TITLE)) > 0) {
		throw new Error("Chrome showed the launcher's notification too");
	}
	proven("Windows: Chrome stays quiet while the launcher runs");
	await clicking("windows-6-launcher-clicked", async () => {
		const where = await windows(["click", TITLE]);
		await launcherShows(launcher, thread.page);
		await until(
			"the launcher's window",
			async () => (await windows(["minimized"])) === "False"
		);
		await sleep(6000);
		await shot("windows-6-launcher-clicked");
		proven(`Windows, launcher: a click on it (${where}) opened the thread`);
	});
}

await prove(async () => {
	mkdirSync(SHOT_OUT, { recursive: true });
	console.log(`Windows: ${await windows(["prepare"])}`);
	start(CHROME, [
		`--remote-debugging-port=${CHROME_PORT}`,
		"--remote-allow-origins=*",
		"--host-resolver-rules=MAP localhost 127.0.0.1",
		"--no-first-run",
		"--no-default-browser-check",
		"about:blank",
	]);
	const chrome = browser(CHROME_PORT);
	await until("Chrome", async () => (await chrome.pages()).length > 0);
	const thread = await startThread();
	try {
		await closedTab(chrome, thread);
		await minimizedLauncher(chrome, thread);
	} catch (error) {
		await shot("windows-failed").catch(() => undefined);
		throw new Error([...missed, error.message].join("\n"), {
			cause: error,
		});
	}
	if (missed.length > 0) {
		throw new Error(missed.join("\n"));
	}
});
