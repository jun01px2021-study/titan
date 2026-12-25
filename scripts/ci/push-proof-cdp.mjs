// What every part of push-proof.yml (#1532) needs: a small client for Chrome's
// debugging port, the reply that makes a notification, and the switch in the
// settings. No packages: Playwright drives a Chromium of its own, and this
// proof needs the Chrome that players have.
import { randomUUID } from "node:crypto";
import { appendFileSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";

export const SITE = "http://localhost:3101";
/** The title of the notification of a reply to a comment. */
export const TITLE = "New Reply";
/** How long a second notification of the same reply gets to turn up. */
const SETTLE_MS = 20_000;
const CALL_MS = 30_000;

/** One line in the log and on the run's page. */
export function proven(line) {
	console.log(`ok  ${line}`);
	const page = process.env.GITHUB_STEP_SUMMARY;
	if (page) {
		appendFileSync(page, `- ${line}\n`);
	}
}

/** Asks until there is an answer; says what never came. */
export async function until(what, ask, seconds = 60) {
	const end = Date.now() + seconds * 1000;
	let last = "";
	while (Date.now() < end) {
		try {
			const answer = await ask();
			if (answer) {
				return answer;
			}
		} catch (error) {
			last = ` (${error.message})`;
		}
		await sleep(1000);
	}
	throw new Error(`${what}: nothing after ${seconds} s${last}`);
}

/** Exactly one now, and still one after a while. */
export async function exactlyOne(what, count, seconds = 120) {
	await until(what, async () => (await count()) > 0, seconds);
	await sleep(SETTLE_MS);
	const shown = await count();
	if (shown !== 1) {
		throw new Error(`${what}: ${shown} are up, not 1`);
	}
}

/* --------------------------------- players -------------------------------- */

/** A demo player that push-proof-site.sh signed in. */
export function player(name) {
	const file = join(process.env.PROOF_DIR, `${name}.json`);
	const [cookie] = JSON.parse(readFileSync(file, "utf8")).cookies;
	return { cookie, header: `${cookie.name}=${cookie.value}` };
}

export const receiver = player("receiver");
export const sender = player("sender");

export async function call(who, method, path, body) {
	const response = await fetch(`${SITE}${path}`, {
		body: body ? JSON.stringify(body) : undefined,
		headers: {
			"Content-Type": "application/json",
			Cookie: who.header,
			"Idempotency-Key": randomUUID(),
			Origin: SITE,
		},
		method,
		signal: AbortSignal.timeout(CALL_MS),
	});
	if (!response.ok) {
		throw new Error(`${method} ${path} answered ${response.status}`);
	}
	return response.json();
}

/** The receiver writes a thread and a comment, for the other to answer. */
export async function startThread() {
	const title = `Notification proof ${Date.now()}`;
	await call(receiver, "POST", "/api/forum/threads", {
		message: "A thread of the notification proof.",
		tagIds: [],
		title,
	});
	const { items } = await call(
		receiver,
		"GET",
		"/api/forum/threads?feed=recent&limit=50"
	);
	const id = items.find((thread) => thread.title === title)?.id;
	if (!id) {
		throw new Error("the new thread is not in the list");
	}
	const { comment } = await call(
		receiver,
		"POST",
		`/api/forum/threads/${id}/comments`,
		{ content: "Who answers this?" }
	);
	return { commentId: comment.id, page: `/forum/thread/${id}`, threadId: id };
}

/** The other player answers: one notification for the receiver. */
export const reply = ({ commentId, threadId }, content) =>
	call(sender, "POST", `/api/forum/threads/${threadId}/comments`, {
		content,
		replyTo: commentId,
	});

/** The demo player's old notifications: read, so none of them is news. */
export const readAll = () =>
	call(receiver, "POST", "/api/core/notifications/read", { all: true });

/* --------------------------------- browser -------------------------------- */

/** The debugging port of one browser. */
export function browser(port) {
	const address = `http://127.0.0.1:${port}/json`;
	const ask = async (path, method = "GET") => {
		const response = await fetch(`${address}${path}`, {
			method,
			signal: AbortSignal.timeout(CALL_MS),
		});
		if (!response.ok) {
			throw new Error(`the debugging port answered ${response.status}`);
		}
		return response;
	};
	const pages = async () =>
		(await (await ask("/list")).json()).filter(
			({ type, url }) => type === "page" && URL.canParse(url)
		);
	return {
		close: (page) => ask(`/close/${page.id}`),
		open: async (url) =>
			(await ask(`/new?${encodeURIComponent(url)}`, "PUT")).json(),
		pages,
	};
}

/** One page's own connection. */
export async function connect(page) {
	const socket = new WebSocket(page.webSocketDebuggerUrl);
	await new Promise((done, fail) => {
		socket.addEventListener("open", done, { once: true });
		socket.addEventListener(
			"error",
			() => fail(new Error("the debugging port refused the connection")),
			{ once: true }
		);
	});
	const waiting = new Map();
	let last = 0;
	socket.addEventListener("message", ({ data }) => {
		const message = JSON.parse(data);
		waiting.get(message.id)?.(message);
		waiting.delete(message.id);
	});
	// Errors name the command only: its values can be a cookie.
	const send = (method, params = {}) =>
		new Promise((done, fail) => {
			last += 1;
			const id = last;
			const timer = setTimeout(() => {
				waiting.delete(id);
				fail(new Error(`${method} got no answer`));
			}, CALL_MS);
			waiting.set(id, ({ error, result }) => {
				clearTimeout(timer);
				if (error) {
					fail(new Error(`${method} failed`));
				} else {
					done(result);
				}
			});
			socket.send(JSON.stringify({ id, method, params }));
		});
	/** `userGesture`: the page sees a real click, as the permission needs. */
	const evaluate = async (expression) => {
		const { exceptionDetails, result } = await send("Runtime.evaluate", {
			awaitPromise: true,
			expression,
			returnByValue: true,
			userGesture: true,
		});
		if (exceptionDetails) {
			throw new Error("the page's script failed");
		}
		return result.value;
	};
	return { close: () => socket.close(), evaluate, send };
}

const ROW = `document.querySelector("#setting-browser-notifications")`;
const IS_ON = `Boolean(${ROW}?.querySelector("[role=switch][aria-checked=true]"))`;
const PRESS = `(() => {
	const button = ${ROW}?.querySelector("button:not([role=switch]):not([disabled])");
	button?.click();
	return Boolean(button);
})()`;

/**
 * Signs the receiver in, turns "This browser" on in the settings and closes
 * the tab. `allow` answers the browser's own question where it asks; `look`
 * takes a picture of the switch.
 */
export async function turnOn(chrome, { allow, look }) {
	const page = await chrome.open("about:blank");
	const tab = await connect(page);
	const { cookie } = receiver;
	await tab.send("Network.setCookie", {
		expires: cookie.expires,
		httpOnly: true,
		name: cookie.name,
		sameSite: "Lax",
		url: SITE,
		value: cookie.value,
	});
	await tab.send("Page.navigate", { url: `${SITE}/settings/general` });
	await until("the switch in the settings", () =>
		tab.evaluate(`Boolean(${ROW})`)
	);
	// The browser's push service can be late to answer a fresh profile.
	await until(
		"notifications turned on",
		async () => {
			if (await tab.evaluate(IS_ON)) {
				return true;
			}
			if (await tab.evaluate(PRESS)) {
				await allow?.();
				await sleep(5000);
			}
			return tab.evaluate(IS_ON);
		},
		180
	);
	await tab.evaluate(`${ROW}.scrollIntoView({ block: "center" })`);
	await look();
	tab.close();
	await chrome.close(page);
	await until("the tab closed", async () =>
		(await chrome.pages()).every(({ url }) => !url.startsWith(SITE))
	);
}

/** The page a click opened, in a tab of its own. */
export const opened = (chrome, path) =>
	until(
		`a tab with ${path}`,
		async () =>
			(await chrome.pages()).some(({ url }) => {
				const { origin, pathname } = new URL(url);
				return origin === SITE && pathname === path;
			}),
		90
	);

/** Runs one device's proof; a failure ends the step without a cookie in it. */
export async function prove(run) {
	try {
		await run();
		process.exit(0);
	} catch (error) {
		console.error(`FAILED  ${error.message}`);
		process.exit(1);
	}
}
