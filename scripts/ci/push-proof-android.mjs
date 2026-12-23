// The phone half of push-proof.yml (#1532): Chrome on an Android emulator with
// Google Play. The site's tab is closed and Chrome is out of memory; the
// notification comes through Google's push service into Android's own shade,
// and a tap on it opens the thread. `adb` does every tap, as a finger would.
import { execFile } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { promisify } from "node:util";

import {
	browser,
	exactlyOne,
	opened,
	prove,
	proven,
	reply,
	startThread,
	TITLE,
	turnOn,
	until,
} from "./push-proof-cdp.mjs";

const { SHOT_OUT } = process.env;
const CHROME = "com.android.chrome";
const PORT = 9222;
const FLAGS =
	"chrome --disable-fre --no-first-run --no-default-browser-check --enable-remote-debugging --remote-allow-origins=*";
const FLAG_FILE = "/data/local/tmp/chrome-command-line";
const SCREEN_FILE = "/sdcard/proof.xml";
const MAX_BYTES = 64 * 1024 * 1024;
const NODE = /<node [^>]*>/gu;
const BOUNDS = /bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/u;
const VERSION = /versionName=(\S+)/u;
const RECORD_KEY = /\bkey=(\S+)/u;

const execute = promisify(execFile);
async function adb(args, encoding = "utf8") {
	const { stdout } = await execute("adb", args, {
		encoding,
		maxBuffer: MAX_BYTES,
		timeout: 60_000,
	});
	return stdout;
}
const shell = (command) => adb(["shell", command]);

const shot = async (name) =>
	writeFileSync(
		join(SHOT_OUT, `${name}.png`),
		await adb(["exec-out", "screencap", "-p"], "buffer")
	);

/** Taps the middle of what has these words; false when nothing has. */
async function tap(words) {
	await shell(`uiautomator dump ${SCREEN_FILE}`);
	const screen = await shell(`cat ${SCREEN_FILE}`);
	const node = (screen.match(NODE) ?? []).find((text) =>
		text.includes(`text="${words}"`)
	);
	const place = BOUNDS.exec(node ?? "");
	if (!place) {
		return false;
	}
	const [left, top, right, bottom] = place.slice(1).map(Number);
	await shell(`input tap ${(left + right) / 2} ${(top + bottom) / 2}`);
	return true;
}

/** Notifications of Chrome with the reply's title that Android shows now. */
async function shown() {
	const dump = await shell("dumpsys notification --noredact");
	const records = dump
		.split("NotificationRecord(")
		.filter(
			(text) => text.includes(`pkg=${CHROME}`) && text.includes(`(${TITLE})`)
		);
	return new Set(records.map((text) => RECORD_KEY.exec(text)?.[1] ?? text))
		.size;
}

const isRunning = async () =>
	(await shell(`pidof ${CHROME} || true`)).trim() !== "";

async function startChrome() {
	const version = VERSION.exec(await shell(`dumpsys package ${CHROME}`));
	if (!version) {
		throw new Error("this Android has no Chrome");
	}
	proven(`Android: Chrome ${version[1]} on an emulator, not a real phone`);
	await shell(`echo "${FLAGS}" > ${FLAG_FILE}`);
	await shell(`am set-debug-app --persistent ${CHROME}`);
	// The site is on the runner; localhost counts as a secure address.
	await adb(["reverse", "tcp:3101", "tcp:3101"]);
	await shell(`pm grant ${CHROME} android.permission.POST_NOTIFICATIONS`);
	await shell(
		`am start -n ${CHROME}/com.google.android.apps.chrome.Main -a android.intent.action.VIEW -d data:,`
	);
	await adb(["forward", `tcp:${PORT}`, "localabstract:chrome_devtools_remote"]);
	const chrome = browser(PORT);
	await until("Chrome", async () => (await chrome.pages()).length > 0, 180);
	return chrome;
}

/** Android ends Chrome as it does when it needs the memory. */
async function leaveChrome() {
	await shell("input keyevent KEYCODE_HOME");
	await sleep(10_000);
	await shell(`am kill ${CHROME}`);
	await sleep(3000);
	proven(
		(await isRunning())
			? "Android: Chrome is in the background, the site's tab is closed"
			: "Android: Chrome is not running at all"
	);
}

await prove(async () => {
	mkdirSync(SHOT_OUT, { recursive: true });
	try {
		const chrome = await startChrome();
		const thread = await startThread();
		await turnOn(chrome, {
			// Chrome's own question; it is not asked a second time.
			allow: () =>
				until("Chrome's question", () => tap("Allow"), 20).catch(
					() => undefined
				),
			look: () => shot("android-1-turned-on"),
		});
		await leaveChrome();
		await reply(thread, "Answer while the tab is closed.");
		await exactlyOne("Android's notification", shown, 180);
		await shell("cmd statusbar expand-notifications");
		await sleep(3000);
		await shot("android-2-tab-closed");
		proven("Android, Chrome: one notification with the site's tab closed");
		await until("the notification in the shade", () => tap(TITLE));
		await opened(chrome, thread.page);
		await sleep(6000);
		await shot("android-3-tapped");
		proven("Android, Chrome: a tap on it opened the thread");
	} catch (error) {
		await shot("android-failed").catch(() => undefined);
		throw error;
	}
});
