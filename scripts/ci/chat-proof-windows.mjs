// The private chats of the released launcher (#2034), next to the website in
// Chrome, on this run's own site: demo players and made-up messages only.
//   - the servers in the list with their newest message (#2036)
//   - an invite accepted in the launcher; unread counts the same in both
//   - a message from the website shows live in the launcher, and back
//   - reading in one place clears the count in the other
//   - a removed player and a blocked player lose the chat at once
//   - a click on a message notification opens that chat in the launcher
//   - no message in a file the launcher wrote
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";

import { lostClick } from "./chat-proof-click.mjs";
import {
	browser,
	call,
	connect,
	player,
	prove,
	proven,
	readAll,
	receiver,
	SITE,
	sender,
	until,
} from "./push-proof-cdp.mjs";
import {
	LAUNCHER_ID,
	shot,
	start,
	startLauncher,
	toasts,
	windows,
} from "./push-proof-launcher.mjs";

const { APPDATA, CHROME, LOCALAPPDATA, SHOT_OUT } = process.env;
const CHROME_PORT = 9333;
const NOTICE = "Private Message";
/** In every message of this run, to look for in the launcher's files. */
const MARK = `proof-${Date.now()}`;
/** The site's rule for "live": well under the 30 s of the slow poll. */
const LIVE_SECONDS = 10;

const STEAM_ID = /^\d{17}$/u;

const mate = player("mate");
const messages = "/api/social/messages";
const groups = "/api/social/group-chats";
const settings = "/api/core/player-settings";
const switches = "/api/core/settings/notifications";
const gifts = "/api/inventory/found";

const text = (words) => `${words} ${MARK}`;
const say = (who, path, words) =>
	call(who, "POST", path, { text: text(words) });

/* ---------------------------------- pages --------------------------------- */

const has = (tab, words, where = "document.body") =>
	tab.evaluate(
		`Boolean(${where}?.innerText.includes(${JSON.stringify(words)}))`
	);
const LOG = `document.querySelector("[role=log]")`;
const row = (words) =>
	`[...document.querySelectorAll("[data-chat-player]")].find((one) => one.innerText.includes(${JSON.stringify(words)}))`;
const named = (selector, label) =>
	`[...document.querySelectorAll(${JSON.stringify(selector)})].find((one) => (one.getAttribute("aria-label") ?? one.innerText).includes(${JSON.stringify(label)}))`;

/**
 * A real mouse click in the middle of what the expression finds, once it stays
 * in its place: a list that still loads moves its rows under the mouse.
 */
async function press(tab, what, found) {
	let last = null;
	const at = await until(what, async () => {
		const now = await tab.evaluate(`(() => {
			const one = ${found};
			if (!one) return null;
			one.scrollIntoView({ block: "center" });
			const { height, left, top, width } = one.getBoundingClientRect();
			return width && height ? { x: left + width / 2, y: top + height / 2 } : null;
		})()`);
		const still = now && now.x === last?.x && now.y === last.y;
		last = now;
		return still ? now : null;
	});
	await tab.send("Input.dispatchMouseEvent", { ...at, type: "mouseMoved" });
	for (const type of ["mousePressed", "mouseReleased"]) {
		await tab.send("Input.dispatchMouseEvent", {
			...at,
			button: "left",
			clickCount: 1,
			type,
		});
	}
}

/** Writes in the open chat and presses Enter, as a player does. */
async function write(tab, words) {
	await until("the message box", () =>
		tab.evaluate(`(() => {
			const box = document.querySelector("textarea[aria-label^='Message to'], [role=textbox][aria-label^='Message to'], input[aria-label^='Message to']");
			box?.focus();
			return Boolean(box) && document.activeElement === box;
		})()`)
	);
	await tab.send("Input.insertText", { text: text(words) });
	await sleep(500);
	for (const type of ["keyDown", "keyUp"]) {
		await tab.send("Input.dispatchKeyEvent", {
			code: "Enter",
			key: "Enter",
			text: type === "keyDown" ? "\r" : undefined,
			type,
			windowsVirtualKeyCode: 13,
		});
	}
}

/** Waits for a message in the open chat; says after how long it came. */
async function arrives(tab, words, seconds) {
	const from = Date.now();
	await until(
		`"${words}" in the open chat`,
		() => has(tab, text(words), LOG),
		seconds
	);
	return ((Date.now() - from) / 1000).toFixed(1);
}

async function picture(tab, name) {
	const { data } = await tab.send("Page.captureScreenshot", { format: "png" });
	writeFileSync(join(SHOT_OUT, `${name}.png`), Buffer.from(data, "base64"));
}

/** The launcher's page at two sizes, light and dark. */
async function pictures(tab, name) {
	for (const theme of ["light", "dark"]) {
		await tab.send("Emulation.setEmulatedMedia", {
			features: [{ name: "prefers-color-scheme", value: theme }],
		});
		await until(`the ${theme} theme`, () =>
			tab.evaluate(
				`document.documentElement.classList.contains(${JSON.stringify(theme)})`
			)
		);
		for (const [size, width, height] of [
			["small", 900, 600],
			["large", 1440, 900],
		]) {
			await tab.send("Emulation.setDeviceMetricsOverride", {
				deviceScaleFactor: 1,
				height,
				mobile: false,
				width,
			});
			await sleep(1500);
			await picture(tab, `${name}-${size}-${theme}`);
		}
	}
	await tab.send("Emulation.clearDeviceMetricsOverride");
	await tab.send("Emulation.setEmulatedMedia", { features: [] });
}

/** Unread chats by the count on Chat in the launcher's sidebar; 0 without. */
const launcherCount = (tab) =>
	tab.evaluate(`(() => {
		const marks = [...document.querySelectorAll("nav[aria-label=Pages] .badge-pop")];
		const mark = marks.find((one) => one.closest("button")?.innerText.includes("Chat"));
		return Number(mark?.innerText.match(/\\d+/u)?.[0] ?? 0);
	})()`);

/** Every chat in the list with what its row says of unread messages. */
const unreadRows = (tab) =>
	tab.evaluate(`[...document.querySelectorAll("[data-chat-player]")]
		.map((one) => one.innerText.match(/(\\d+)\\+?\\s*unread/u)?.[1])
		.filter(Boolean).sort().join(",")`);

/**
 * The website in Chrome, signed in as one demo player. New gifts count as seen
 * first: their window opens over the page and takes the next click.
 */
async function website(chrome, who, path) {
	const { items } = await call(who, "GET", gifts);
	if (items.length > 0) {
		await call(who, "POST", `${gifts}/seen`, {
			ids: items.map(({ id }) => id),
		});
	}
	const tab = await connect(await chrome.open("about:blank"));
	await tab.send("Network.setCookie", {
		expires: who.cookie.expires,
		httpOnly: true,
		name: who.cookie.name,
		sameSite: "Lax",
		url: SITE,
		value: who.cookie.value,
	});
	await tab.send("Page.navigate", { url: `${SITE}${path}` });
	return tab;
}

const go = (tab, hash) =>
	tab.evaluate(`void (location.hash = ${JSON.stringify(hash)})`);

/* ---------------------------------- proof --------------------------------- */

/** Files the launcher wrote that have a message in them. The browser's own
 * storage counts too, but its cache of open pages is locked while it runs. */
function written() {
	const found = [];
	const look = (folder) => {
		for (const one of readdirSync(folder, { withFileTypes: true })) {
			const path = join(folder, one.name);
			if (one.isDirectory()) {
				look(path);
				continue;
			}
			try {
				if (readFileSync(path).includes(MARK)) {
					found.push(one.name);
				}
			} catch {
				// Locked by the running browser part.
			}
		}
	};
	for (const root of [APPDATA, LOCALAPPDATA]) {
		try {
			look(join(root, LAUNCHER_ID));
		} catch {
			// This one has no folder.
		}
	}
	return found;
}

const steamId = async (who) => {
	const { user } = await call(who, "GET", "/api/auth/get-session");
	if (!STEAM_ID.test(user?.steamId ?? "")) {
		throw new Error("the demo player has no SteamID");
	}
	return user.steamId;
};

/** A made-up message on a server that is on, in the launcher's list. */
async function servers(launcher) {
	const { channels } = await call(sender, "GET", "/api/chat/channels");
	const on = channels.find(({ kind, online }) => kind === "server" && online);
	if (!on) {
		throw new Error("no demo server is on");
	}
	const message = "Good game, one more map?";
	await call(sender, "POST", "/api/chat/messages", {
		channel: on.id,
		message,
	});
	await until(
		"the server's newest message in the list",
		() => has(launcher, message),
		90
	);
	proven("a server's row shows its newest message in the launcher");
	await pictures(launcher, "chats-0-servers");
}

async function counts(launcher, chrome, me, group) {
	await go(launcher, "#home");
	const before = await launcherCount(launcher);
	await say(sender, `${messages}/${me}`, "First.");
	await say(mate, `${groups}/guild/messages`, "Guild first.");
	await say(sender, `${groups}/${group}/messages`, "Group first.");
	await until(
		"the count on Chat",
		async () => (await launcherCount(launcher)) >= before + 3,
		90
	);
	await go(launcher, "#chat");
	const site = await website(chrome, receiver, "/messages");
	const same = await until("the same unread counts in both", async () => {
		const [here, there] = [await unreadRows(launcher), await unreadRows(site)];
		return here !== "" && here === there ? here : null;
	});
	proven(`unread counts are the same in the launcher and on the site: ${same}`);
	await picture(launcher, "chats-1-unread-launcher");
	await picture(site, "chats-1-unread-website");

	const shown = await launcherCount(launcher);
	const lost = await lostClick(site, async () => {
		await press(site, "the group on the site", row("Proof crew"));
		await until(
			"the group open on the site",
			() =>
				site.evaluate(`location.pathname.endsWith(${JSON.stringify(group)})`),
			20
		);
	});
	await until(
		"the count falls in the launcher",
		async () => (await launcherCount(launcher)) === shown - 1,
		90
	);
	proven("a chat read on the site is read in the launcher");
	await press(launcher, "the guild chat in the launcher", row("Night Owls"));
	await arrives(launcher, "Guild first.", 30);
	await until("the site has it read", async () => {
		const [here, there] = [await unreadRows(launcher), await unreadRows(site)];
		return here === there;
	});
	proven("a chat read in the launcher is read on the site");
	await pictures(launcher, "chats-2-guild");
	site.close();
	if (lost) {
		throw lost;
	}
}

async function bothWays(launcher, chrome, me, other) {
	await go(launcher, `#chat/messages/${other}`);
	await arrives(launcher, "First.", 30);
	const site = await website(chrome, sender, `/messages/${me}`);
	await arrives(site, "First.", 60);
	await sleep(5000);
	await write(site, "Sent on the website.");
	const there = await arrives(launcher, "Sent on the website.", LIVE_SECONDS);
	proven(`website to launcher: on the screen after ${there} s`);
	await write(launcher, "Sent in the launcher.");
	const back = await arrives(site, "Sent in the launcher.", LIVE_SECONDS);
	proven(`launcher to website: on the screen after ${back} s`);
	await pictures(launcher, "chats-3-private");
	await picture(site, "chats-3-private-website");
	site.close();
}

async function losing(launcher, me, other, group) {
	await go(launcher, `#chat/messages/group/${group}`);
	await arrives(launcher, "Group first.", 30);
	await pictures(launcher, "chats-4-group");
	await call(sender, "DELETE", `${groups}/${group}/members/${me}`);
	await until(
		"the removed player's chat closed",
		async () =>
			(await has(launcher, "You are not in this chat")) &&
			!(await has(launcher, text("Group first."))),
		45
	);
	proven("a removed player loses the open chat and its messages");
	await picture(launcher, "chats-5-removed");

	await go(launcher, `#chat/messages/${other}`);
	await arrives(launcher, "First.", 30);
	await call(sender, "PUT", `/api/social/blocks/${me}`, { blocked: true });
	try {
		await until(
			"the blocked player can't write",
			() => has(launcher, "they blocked you"),
			60
		);
		proven("a blocked player can't write any more");
		await picture(launcher, "chats-6-blocked");
	} finally {
		// The notification part needs the two to write to each other.
		await call(sender, "PUT", `/api/social/blocks/${me}`, { blocked: false });
	}
}

async function notice(app, other, me) {
	const launcher = await connect((await app.pages())[0]);
	await go(launcher, "#home");
	launcher.close();
	await readAll();
	// Private messages follow the Activity switch, which starts off.
	await call(receiver, "PATCH", switches, { categories: { activity: true } });
	await windows(["clear", LAUNCHER_ID]);
	await sleep(65_000);
	if ((await windows(["minimize"])) !== "True") {
		throw new Error("the launcher did not minimize");
	}
	await say(sender, `${messages}/${me}`, "For the notification.");
	await until(
		"the message notification",
		async () => (await toasts(LAUNCHER_ID, NOTICE)) > 0,
		180
	);
	await shot("chats-7-notification");
	const where = await windows(["click", NOTICE]);
	await until(
		"the chat in the launcher",
		async () =>
			(await app.pages()).some(({ url }) =>
				url.endsWith(`#chat/messages/${other}`)
			),
		60
	);
	await sleep(4000);
	await shot("chats-8-notification-clicked");
	proven(`a click on the notification (${where}) opened the chat`);
}

await prove(async () => {
	mkdirSync(SHOT_OUT, { recursive: true });
	console.log(`Windows: ${await windows(["prepare"])}`);
	const [me, other] = [await steamId(receiver), await steamId(sender)];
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
	// Whoever takes messages from everyone is in a new group at once: an invite
	// only goes to a player who doesn't.
	await call(receiver, "PATCH", settings, { privateMessages: "nobody" });
	await call(sender, "POST", groups, { name: "Proof crew", players: [me] });
	// The launcher shows the account's theme: "system" lets the pictures pick.
	await call(receiver, "PATCH", settings, {
		appearance: "system",
		privateMessages: "everyone",
	});
	const { groups: made } = await call(sender, "GET", groups);
	const group = made.find(({ name }) => name === "Proof crew")?.id;
	if (!group) {
		throw new Error("the new group is not in the list");
	}
	const app = await startLauncher();
	const launcher = await connect((await app.pages())[0]);
	// Every part runs, so one run shows all that is wrong.
	const failed = [];
	const part = async (name, run) => {
		try {
			await run();
		} catch (error) {
			failed.push(name);
			console.error(`FAILED  ${name}: ${error.message}`);
			await shot(`chats-failed-${name}`).catch(() => undefined);
		}
	};
	await part("servers", async () => {
		await go(launcher, "#chat");
		await servers(launcher);
	});
	await part("invite", async () => {
		await press(
			launcher,
			"the invite",
			named("button", "Accept the invite to Proof crew")
		);
		await until("the group in the list", () =>
			launcher.evaluate(`Boolean(${row("Proof crew")})`)
		);
		proven("an invite is accepted in the launcher");
	});
	await part("counts", () => counts(launcher, chrome, me, group));
	await part("both-ways", () => bothWays(launcher, chrome, me, other));
	await part("losing", () => losing(launcher, me, other, group));
	launcher.close();
	await part("notice", () => notice(app, other, me));
	await part("files", () => {
		const files = written();
		if (files.length > 0) {
			throw new Error(`messages are in files: ${files.join(", ")}`);
		}
		proven("no message is in a file of the launcher");
	});
	if (failed.length > 0) {
		throw new Error(`these parts: ${failed.join(", ")}`);
	}
});
