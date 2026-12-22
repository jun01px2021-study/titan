// The group photo of /thanks (#1471, the Thanks photo workflow,
// .github/workflows/thanks-photo.yml), from the live page in the Playwright
// image, with no repo install. `PHOTO_MODE`:
//
//   shoot    opens the page's 3D view with everyone in full detail (?photo)
//            and writes the picture (WebP) plus where each guest stands in
//            it, in the order of components/thanks/guests.ts, with the class
//            they stand as (JSON). The files go to apps/web/public/art/thanks
//            and components/thanks/photo.json.
//   measure  loads the page once and logs its size, requests, when the group
//            photo shows and the frame rate. The phone is a mid-range one:
//            4x slower processor, 4G (8.1 Mbps, 165 ms).
//
// `PHOTO_SIZE` is desktop or phone. The runner has no graphics card, so 3D is
// drawn by the processor: compare frame rates with each other only.
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
// biome-ignore lint/correctness/noUndeclaredDependencies: the workflow installs both next to this script in the Playwright image; the repo never does
import { chromium } from "playwright-core";
// biome-ignore lint/correctness/noUndeclaredDependencies: as above
import sharp from "sharp";

const PAGE = "https://titan.tf/thanks";
const out = process.env.PHOTO_OUT || "photo";
const mode = process.env.PHOTO_MODE || "measure";
const size = process.env.PHOTO_SIZE === "phone" ? "phone" : "desktop";
const EVERYONE_MS = 12 * 60_000;
const MEASURE_MS = 3 * 60_000;
const WATCH_MS = 10_000;

/** The windows the picture is shot in; the page draws the 3D at 2x. */
const SHOOT = {
	desktop: { height: 1000, width: 1440 },
	phone: { height: 900, width: 600 },
}[size];
const MEASURE = {
	desktop: { height: 900, width: 1440 },
	phone: { height: 844, width: 390 },
}[size];

mkdirSync(out, { recursive: true });
const browser = await chromium.launch({
	args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
});

/** In the page: when the photo and then everyone showed (ms after opening). */
function watchPhoto() {
	const seen = { everyone: null, photo: null };
	window.thanksSeen = seen;
	const timer = setInterval(() => {
		const picture = document.querySelector(".thx-photo img");
		const live = document.querySelector(".thx-canvas--live");
		if (picture?.complete && picture.naturalWidth > 0) {
			seen.photo ??= performance.now();
			seen.everyone ??= performance.now();
		}
		if (live) {
			seen.photo ??= performance.now();
			if (!document.querySelector(".thx-stage-count")) {
				seen.everyone ??= performance.now();
			}
		}
		if (seen.everyone !== null) {
			clearInterval(timer);
		}
	}, 50);
}

/** In the page: frames drawn in `ms`. */
function countFrames(ms) {
	return new Promise((resolve) => {
		const start = performance.now();
		let frames = 0;
		const tick = () => {
			frames += 1;
			if (performance.now() - start < ms) {
				requestAnimationFrame(tick);
			} else {
				resolve((frames * 1000) / (performance.now() - start));
			}
		};
		requestAnimationFrame(tick);
	});
}

/** In the page: each guest's place in the photo as shares of it. */
function placesInPhoto() {
	const stage = document.querySelector(".thx-stage").getBoundingClientRect();
	const names = [...document.querySelectorAll(".thx-name-text")];
	const metas = [...document.querySelectorAll(".thx-name-meta")];
	return [...document.querySelectorAll(".thx-tag")].map((tag, i) => {
		const [x, y] = tag.style.transform.match(/-?[\d.]+/g).map(Number);
		return {
			cls: metas[i]?.textContent.split(" · ").at(-1).toLowerCase() ?? "",
			name: names[i]?.textContent ?? "",
			x: Number((x / stage.width).toFixed(4)),
			y: Number((y / stage.height).toFixed(4)),
		};
	});
}

async function shoot() {
	const page = await browser.newPage({
		deviceScaleFactor: 2,
		reducedMotion: "reduce",
		viewport: SHOOT,
	});
	page.setDefaultTimeout(0);
	await page.goto(`${PAGE}?photo`, { waitUntil: "domcontentloaded" });
	await page.locator(".thx-stage").scrollIntoViewIfNeeded();
	await page.waitForSelector(".thx-canvas--live", { timeout: EVERYONE_MS });
	const count = page.locator(".thx-stage-count");
	let last = "";
	let still = 0;
	// Done when everyone is in, or nobody new came for two minutes.
	while (still < 12 && (await count.count()) > 0) {
		// biome-ignore lint/performance/noAwaitInLoops: one look every ten seconds
		await page.waitForTimeout(10_000);
		const now = await count.textContent({ timeout: 5000 }).catch(() => "");
		still = now === last ? still + 1 : 0;
		last = now;
	}
	console.log(still >= 12 ? `stopped at "${last}"` : "everyone is in");
	await page.addStyleTag({
		content:
			".thx-stage{border-radius:0!important}.thx-tags,.thx-stage-count{display:none!important}",
	});
	await page.waitForTimeout(15_000);
	const png = await page.locator(".thx-stage").screenshot({ timeout: 0 });
	const places = await page.evaluate(placesInPhoto);
	const { height, width } = await sharp(png).metadata();
	console.log(`${size}: ${width}x${height}, ${places.length} guests`);
	writeFileSync(join(out, `group-${size}.png`), png);
	writeFileSync(join(out, `group-${size}.json`), JSON.stringify(places));
	const widths = size === "phone" ? [720, width] : [1200, width];
	await Promise.all(
		widths.map((to, i) =>
			sharp(png)
				.resize({ width: to })
				.webp({ effort: 6, quality: 82 })
				.toFile(join(out, `group-${size}${i === 0 ? "-small" : ""}.webp`))
		)
	);
}

async function measure() {
	const phone = size === "phone";
	const context = await browser.newContext({
		deviceScaleFactor: phone ? 3 : 1,
		hasTouch: phone,
		isMobile: phone,
		viewport: MEASURE,
	});
	const page = await context.newPage();
	const cdp = await context.newCDPSession(page);
	await cdp.send("Network.enable");
	if (phone) {
		await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
		await cdp.send("Network.emulateNetworkConditions", {
			downloadThroughput: (8.1 * 1024 * 1024) / 8,
			latency: 165,
			offline: false,
			uploadThroughput: (1.35 * 1024 * 1024) / 8,
		});
	}
	let bytes = 0;
	const urls = [];
	cdp.on("Network.loadingFinished", (e) => {
		bytes += e.encodedDataLength;
	});
	cdp.on("Network.requestWillBeSent", (e) => urls.push(e.request.url));
	await page.addInitScript(watchPhoto);
	await page.goto(PAGE, { timeout: 120_000, waitUntil: "load" });
	await page.locator(".thx-stage").scrollIntoViewIfNeeded();
	await page
		.waitForFunction("window.thanksSeen.everyone !== null", null, {
			timeout: MEASURE_MS,
		})
		.catch(() => console.log("not everyone was in after 3 minutes"));
	const seen = await page.evaluate("window.thanksSeen");
	const fps = await page.evaluate(countFrames, WATCH_MS);
	const result = {
		everyoneMs: seen.everyone && Math.round(seen.everyone),
		fps: Number(fps.toFixed(1)),
		lookRequests: urls.filter((u) => u.includes("/api/worn-look/")).length,
		megabytes: Number((bytes / 1e6).toFixed(2)),
		models: urls.filter((u) => u.includes(".glb")).length,
		photoMs: seen.photo && Math.round(seen.photo),
		requests: urls.length,
		size,
	};
	console.log(JSON.stringify(result));
	writeFileSync(join(out, `measure-${size}.json`), JSON.stringify(result));
}

try {
	await (mode === "shoot" ? shoot() : measure());
} finally {
	await browser.close();
}
