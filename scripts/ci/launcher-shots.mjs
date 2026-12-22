// Shoots the running Titan Launcher through WebView2's debugging port, page by
// page, light and dark, at twice the size (.github/workflows/launcher-shots.yml).
// A titan.tf page inside the launcher is a second webview over the window's
// page area: it is shot too (`-site`), and places.json says where it sits.
import { writeFile } from "node:fs/promises";
// biome-ignore lint/correctness/noUndeclaredDependencies: the workflow installs playwright-core next to this script; the repo never does
import { chromium } from "playwright-core";

const OUT = process.env.SHOT_OUT ?? "shots";
const PAGES = (process.env.SHOT_PAGES || "home").split(/\s+/u).filter(Boolean);
const [WIDTH, HEIGHT] = (process.env.SHOT_SIZE || "1180x760")
	.split("x")
	.map(Number);
const SCALE = 2;
const PORT = "http://127.0.0.1:9222";
const START_MS = 60_000;
const SETTLE_MS = 5000;
const SITE_SETTLE_MS = 9000;

const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

async function until(what, read) {
	const end = Date.now() + START_MS;
	let last;
	while (Date.now() < end) {
		try {
			const value = await read();
			if (value) {
				return value;
			}
		} catch (error) {
			last = error;
		}
		await sleep(500);
	}
	throw new Error(`${what} did not show: ${last ?? "timeout"}`);
}

const browser = await until("the launcher", () =>
	chromium.connectOverCDP(PORT)
);
const pages = () => browser.contexts().flatMap((context) => context.pages());
const find = (test) => pages().find((page) => test(new URL(page.url())));
const isSite = (url) => url.hostname === "titan.tf";

const main = await until("the window", () =>
	find((url) => url.hostname === "tauri.localhost")
);

/** One webview's picture; the size it has in the window stays. */
async function shoot(page, file, size) {
	const cdp = await page.context().newCDPSession(page);
	await cdp.send("Emulation.setDeviceMetricsOverride", {
		...size,
		deviceScaleFactor: SCALE,
		mobile: false,
	});
	await sleep(1500);
	const { data } = await cdp.send("Page.captureScreenshot", { format: "png" });
	await writeFile(`${OUT}/${file}.png`, Buffer.from(data, "base64"));
	await cdp.send("Emulation.clearDeviceMetricsOverride");
	await cdp.detach();
	console.log(file, size);
}

const places = {};
for (const theme of ["dark", "light"]) {
	for (const name of PAGES) {
		const file = `${name.replaceAll(/[^a-z0-9]+/giu, "-")}-${theme}`;
		await main.evaluate(
			([picked, hash]) => {
				localStorage.setItem("theme", picked);
				// The picture outlives the holiday.
				localStorage.setItem("seasonal-effects", "off");
				location.hash = hash;
				location.reload();
			},
			[theme, name]
		);
		await sleep(SETTLE_MS);
		if (name.startsWith("site/")) {
			const site = await until(name, () => find(isSite));
			await sleep(SITE_SETTLE_MS);
			const size = await site.evaluate(() => ({
				height: innerHeight,
				width: innerWidth,
			}));
			const shown = await main.evaluate(() => ({
				height: innerHeight,
				width: innerWidth,
			}));
			places[file] = { site: size, window: shown };
			await shoot(site, `${file}-site`, size);
			await shoot(main, file, shown);
		} else {
			await shoot(main, file, { height: HEIGHT, width: WIDTH });
		}
	}
}
await writeFile(`${OUT}/places.json`, JSON.stringify(places, null, "\t"));
await browser.close();
