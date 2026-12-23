// Takes the pictures of the Wardrobe (packages/contracts/src/
// wardrobe-catalog.ts) with nothing behind the figure (#1780): stances,
// taunts, animated avatars and unusual effects. Writes, under --out <dir>:
//
//   <file>.webp        the still, for apps/web/public/wardrobe
//   <file>-loop.webp   the moving picture of an item that has a `clip`. An
//                      animated WebP and not a video: Safari shows no
//                      see-through WebM
//   review/dark.png    every still on the site's dark and light card
//   review/light.png
//   review/<file>.png  the moments of a moving item or an effect, to choose
//                      STILL_AT from
//
// It fails when a figure runs into the edge of the canvas, so no hand, foot or
// flame is ever cut off; the pictures still come out, to look at. A new item needs its animation in
// components/wardrobe/wardrobe-acts.ts first. After new pictures, raise
// DRAWING in packages/contracts/src/wardrobe-art.ts: browsers keep
// the old ones.
//
// The models come from titan.tf, so this runs on GitHub Actions:
//   gh workflow run item-art.yml -f wardrobe=true -f items=all
import { mkdirSync } from "node:fs";
import { basename, join } from "node:path";
import { WARDROBE, type WardrobeItem } from "@hype/contracts/wardrobe-catalog";
import { chromium } from "@playwright/test";
import { build, serve } from "bun";
import sharp from "sharp";

import type { ArtPage, Cut } from "./art-page";
import { bestLoop, crossFade, type Frame } from "./loops";

const SITE = "https://titan.tf";
/** What the page may read through this server: models and the item data. */
const REMOTE = ["/assets/", "/api/tf2-data/files/"];
const LOAD_MS = 2 * 60_000;
/** The longest side of a still and of a moving picture, in pixels. */
const STILL = 720;
const LOOP = 440;
const FPS = 15;
/** Each side's room around the figure, over its longest side. */
const MARGIN = 0.02;
/** How long each moving item is filmed, in seconds, and where its still is
 * taken (STILL_AT). TF2's animations are filmed whole; an effect never repeats, so its
 * end fades into its start (`fade`). */
const FILMED: Record<string, { fade?: number; seconds: number }> = {
	"avatar-laugh": { seconds: 5 },
	"taunt-kazotsky": { seconds: 11.7 },
	"unusual-burning-flames": { fade: 0.6, seconds: 3 },
};
const STILL_AT: Record<string, number> = {
	"avatar-laugh": 2,
	"taunt-kazotsky": 1.6,
	"unusual-burning-flames": 1,
	"unusual-circling-heart": 0.8,
};
/** An effect with no moving picture is filmed this long for the review. */
const EFFECT_SECONDS = 5;
const CARDS = { dark: "#1c1c20", light: "#f1f1f3" };
const CELL = 260;

const args = process.argv.slice(2);
const at = args.indexOf("--out");
const out = at < 0 ? "wardrobe-art" : (args[at + 1] ?? "wardrobe-art");
const wanted = args.filter((_, i) => at < 0 || (i !== at && i !== at + 1));
const items = WARDROBE.filter(
	({ id }) =>
		wanted.length === 0 || wanted.includes("all") || wanted.includes(id)
);
if (items.length === 0) {
	throw new Error(`no Wardrobe item in: ${wanted.join(" ")}`);
}
mkdirSync(join(out, "review"), { recursive: true });

const built = await build({
	entrypoints: [join(import.meta.dir, "render-wardrobe-art-page.ts")],
	minify: true,
	target: "browser",
});
if (!built.success) {
	console.error(built.logs.join("\n"));
	process.exit(1);
}
const code = await built.outputs[0]?.text();
const HTML = `<!doctype html><meta charset="utf-8"><style>
html,body{margin:0}canvas{display:block;width:100vw;height:100vh}
</style><canvas></canvas><script type="module" src="/page.js"></script>`;

const server = serve({
	fetch: async (req) => {
		const { pathname, search } = new URL(req.url);
		if (REMOTE.some((path) => pathname.startsWith(path))) {
			const answer = await fetch(`${SITE}${pathname}${search}`, {
				headers: { "user-agent": "titan-wardrobe-art/1.0" },
			});
			if (!answer.ok) {
				console.error(`${pathname}: HTTP ${answer.status}`);
			}
			return new Response(await answer.arrayBuffer(), {
				headers: {
					"content-type":
						answer.headers.get("content-type") ?? "application/octet-stream",
				},
				status: answer.status,
			});
		}
		if (pathname === "/page.js") {
			return new Response(code, {
				headers: { "content-type": "text/javascript" },
			});
		}
		return new Response(HTML, { headers: { "content-type": "text/html" } });
	},
	hostname: "127.0.0.1",
	idleTimeout: 120,
	port: 0,
});

const failures = new Set<string>();
const browser = await chromium.launch({
	args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
});

/** Opens an item's figure; the answer draws it `ms` later than before. */
async function open(id: string, scale: number) {
	const page = await browser.newPage({
		deviceScaleFactor: scale,
		viewport: { height: 1000, width: 1300 },
	});
	page.setDefaultTimeout(LOAD_MS);
	page.on("pageerror", (e) => console.error(e));
	await page.goto(`http://127.0.0.1:${server.port}/?item=${id}`);
	// By the clock: the page keeps its frames for the script, so waiting for
	// one of them never ends.
	await page.waitForFunction("window.ready || window.failed", undefined, {
		polling: 250,
	});
	const failed = await page.evaluate(
		() => (window as unknown as ArtPage).failed
	);
	if (failed) {
		throw new Error(failed);
	}
	return {
		close: () => page.close(),
		draw: async (ms: number): Promise<Cut> => {
			const cut = await page.evaluate(
				(step) => (window as unknown as ArtPage).draw(step),
				ms
			);
			if (!cut) {
				throw new Error("an empty picture");
			}
			if (cut.edge) {
				failures.add(`${id}: the figure runs into the edge`);
			}
			return cut;
		},
	};
}

/** Draws `count` moments, 1/FPS apart, after `skip` that are not kept. */
async function film(id: string, count: number, skip = 0) {
	const shot = await open(id, count > 1 ? 1 : 2);
	const cuts: Cut[] = [];
	for (let i = 0; i < skip + count; i += 1) {
		// biome-ignore lint/performance/noAwaitInLoops: one clock, one moment after the other
		const cut = await shot.draw(1000 / FPS);
		if (i >= skip) {
			cuts.push(cut);
		}
	}
	await shot.close();
	return cuts;
}

/** The cuts on one frame that holds them all, the longest side `size`. */
async function framed(cuts: Cut[], size: number): Promise<Frame[]> {
	const left = Math.min(...cuts.map((cut) => cut.x));
	const top = Math.min(...cuts.map((cut) => cut.y));
	const width = Math.max(...cuts.map((cut) => cut.x + cut.width)) - left;
	const height = Math.max(...cuts.map((cut) => cut.y + cut.height)) - top;
	const room = Math.ceil(Math.max(width, height) * MARGIN);
	return await Promise.all(
		cuts.map(async (cut) => {
			const whole = await sharp(Buffer.from(cut.data, "base64"), {
				raw: { channels: 4, height: cut.height, width: cut.width },
			})
				.extend({
					background: { alpha: 0, b: 0, g: 0, r: 0 },
					bottom: top + height - cut.y - cut.height + room,
					left: cut.x - left + room,
					right: left + width - cut.x - cut.width + room,
					top: cut.y - top + room,
				})
				.png()
				.toBuffer();
			const { data, info } = await sharp(whole)
				.resize({ fit: "inside", height: size, width: size })
				.ensureAlpha()
				.raw()
				.toBuffer({ resolveWithObject: true });
			return { data, height: info.height, width: info.width };
		})
	);
}

const asSharp = ({ data, height, width }: Frame) =>
	sharp(data, { raw: { channels: 4, height, width } });

/** Pictures side by side on a card colour, `across` in a row. */
async function sheet(
	frames: Frame[],
	card: string,
	across: number,
	file: string
) {
	const cells = await Promise.all(
		frames.map(async (frame, i) => ({
			input: await asSharp(frame)
				.resize({
					background: { alpha: 0, b: 0, g: 0, r: 0 },
					fit: "contain",
					height: CELL,
					width: CELL,
				})
				.png()
				.toBuffer(),
			left: (i % across) * CELL,
			top: Math.floor(i / across) * CELL,
		}))
	);
	await sharp({
		create: {
			background: card,
			channels: 3,
			height: Math.ceil(frames.length / across) * CELL,
			width: across * CELL,
		},
	})
		.composite(cells)
		.png()
		.toFile(join(out, "review", file));
}

async function moving(item: WardrobeItem, file: string) {
	const { fade = 0, seconds } = FILMED[item.id] ?? { seconds: 4 };
	const count = Math.round(seconds * FPS);
	const extra = Math.round(fade * FPS);
	const cuts = await film(item.id, count + extra);
	const all = await framed(cuts, LOOP);
	const chosen = extra > 0 ? crossFade(all, extra) : bestLoop(all, FPS);
	const start = all.indexOf(chosen[0] as Frame);
	// Framed again on the chosen moments: a jump or a raised arm that the loop
	// leaves out takes no room.
	const frames =
		chosen.length === all.length || extra > 0
			? chosen
			: await framed(cuts.slice(start, start + chosen.length), LOOP);
	const [first] = frames;
	if (!first) {
		throw new Error("no frames");
	}
	const { size } = await sharp(
		Buffer.concat(frames.map((frame) => frame.data)),
		{
			limitInputPixels: false,
			raw: {
				channels: 4,
				height: first.height * frames.length,
				pageHeight: first.height,
				width: first.width,
			},
		}
	)
		.webp({
			alphaQuality: 85,
			delay: frames.map(() => Math.round(1000 / FPS)),
			effort: 5,
			loop: 0,
			quality: 72,
		})
		.toFile(join(out, `${file}-loop.webp`));
	console.log(
		`${file}-loop: ${first.width}x${first.height}, ${frames.length} of ${all.length} frames, ${Math.round(size / 1024)} KB`
	);
	await moments(all, file);
}

/** The review sheet of a filmed item: five moments of each second. */
async function moments(all: Frame[], file: string) {
	const every = Math.max(1, Math.round(FPS / 5));
	await sheet(
		all.filter((_, i) => i % every === 0),
		CARDS.dark,
		10,
		`${file}.png`
	);
}

async function still(item: WardrobeItem, file: string) {
	const skip = Math.round((STILL_AT[item.id] ?? 0) * FPS);
	const [frame] = await framed(await film(item.id, 1, skip), STILL);
	if (!frame) {
		throw new Error("no picture");
	}
	const { size } = await asSharp(frame)
		.webp({ alphaQuality: 95, effort: 6, quality: 84 })
		.toFile(join(out, `${file}.webp`));
	console.log(
		`${file}: ${frame.width}x${frame.height}, ${Math.round(size / 1024)} KB`
	);
	return frame;
}

try {
	const stills: Frame[] = [];
	for (const item of items) {
		const file = basename(new URL(item.image, SITE).pathname, ".webp");
		try {
			// biome-ignore lint/performance/noAwaitInLoops: the runner draws on its processor, one figure at a time
			stills.push(await still(item, file));
			if (item.clip) {
				await moving(item, file);
			} else if (item.id.startsWith("unusual-")) {
				const cuts = await film(item.id, EFFECT_SECONDS * FPS);
				await moments(await framed(cuts, LOOP), file);
			}
		} catch (e) {
			// The others still come out, for review.
			const why = `${item.id}: ${(e as Error).message}`;
			console.error(why);
			failures.add(why);
		}
	}
	await Promise.all(
		Object.entries(CARDS).map(([name, card]) =>
			sheet(stills, card, 5, `${name}.png`)
		)
	);
} finally {
	await browser.close();
	server.stop(true);
}
if (failures.size > 0) {
	console.error([...failures].join("\n"));
	process.exit(1);
}
