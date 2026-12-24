// What the proof scripts of the released Titan Launcher share: its open
// window, its commands, and pictures at twice the size. Runs next to them on
// a throwaway machine (.github/workflows/launcher-shots.yml).
import { writeFile } from "node:fs/promises";
// biome-ignore lint/correctness/noUndeclaredDependencies: the workflow installs playwright-core next to this script; the repo never does
import { chromium } from "playwright-core";

const OUT = process.env.SHOT_OUT ?? "shots";
const SETTLE_MS = 5000;
const SIZE = { height: 860, width: 1180 };

export const WAIT_MS = 120_000;

export const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

/** Notes what was checked in the run's summary, or stops. */
export const expect = (holds, what) => {
	if (!holds) {
		throw new Error(`not so: ${what}`);
	}
	console.log(`::notice::${what}`);
};

export const browser = await chromium.connectOverCDP("http://127.0.0.1:9222");
export const main = browser
	.contexts()
	.flatMap((context) => context.pages())
	.find((page) => new URL(page.url()).hostname === "tauri.localhost");

export const invoke = (command, args) =>
	main.evaluate(
		([name, input]) => window.__TAURI_INTERNALS__.invoke(name, input),
		[command, args]
	);

/** A button of the page itself, by its whole name. */
export const button = (name) =>
	main.getByRole("main").getByRole("button", { exact: true, name });

/** Loads the window anew on a page. */
export async function open(hash, theme, lite = false) {
	await invoke("update_settings", { patch: { appearance: theme } });
	await main.evaluate(
		([next, appearance, low]) => {
			localStorage.setItem("theme", appearance);
			localStorage.setItem("seasonal-effects", "off");
			localStorage.setItem("low-performance", low ? "on" : "off");
			location.hash = next;
			setTimeout(() => location.reload(), 50);
		},
		[hash, theme, lite]
	);
	await sleep(SETTLE_MS);
}

export async function shoot(file) {
	const cdp = await main.context().newCDPSession(main);
	await cdp.send("Emulation.setDeviceMetricsOverride", {
		...SIZE,
		deviceScaleFactor: 2,
		mobile: false,
	});
	await sleep(1500);
	const { data } = await cdp.send("Page.captureScreenshot", { format: "png" });
	await writeFile(`${OUT}/${file}.png`, Buffer.from(data, "base64"));
	await cdp.send("Emulation.clearDeviceMetricsOverride");
	await cdp.detach();
}

/** A page in both themes; ends in the dark one. */
export async function both(hash, name, ready) {
	for (const theme of ["light", "dark"]) {
		await open(hash, theme);
		await ready().waitFor({ timeout: WAIT_MS });
		await shoot(`${name}-${theme}`);
	}
}

/** Runs a proof; when it stops, the window as it was then is kept too. */
export async function prove(name, steps) {
	try {
		await steps();
	} catch (error) {
		await shoot(`${name}-stopped`).catch(() => undefined);
		throw error;
	}
	await browser.close();
}
