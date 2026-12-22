// Measures /thanks on the live site (#1471, the Thanks photo workflow,
// .github/workflows/thanks-photo.yml) in the Playwright image, with no repo
// install: the page's size, requests, when the group photo shows and the
// frame rate. `PHOTO_SIZE` is desktop or phone; the phone is a mid-range one:
// 4x slower processor, 4G (8.1 Mbps, 165 ms). The runner has no graphics
// card, so 3D is drawn by the processor: compare frame rates with each other
// only. The photo itself is made by apps/web/scripts/thanks-photo.
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
// biome-ignore lint/correctness/noUndeclaredDependencies: the workflow installs both next to this script in the Playwright image; the repo never does
import { chromium } from "playwright-core";

const PAGE = "https://titan.tf/thanks";
const out = process.env.PHOTO_OUT || "photo";
const size = process.env.PHOTO_SIZE === "phone" ? "phone" : "desktop";
const MEASURE_MS = 3 * 60_000;
const WATCH_MS = 10_000;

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
	await measure();
} finally {
	await browser.close();
}
