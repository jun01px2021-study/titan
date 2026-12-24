// Renders a still picture of every avatar backdrop (titan#1833), the ones the
// profile themes bring too. On the site a backdrop is CSS; the server lays the
// still behind a player's Titan 3D avatar for the places that show a plain
// picture (apps/server/src/services/core/avatar-look.ts).
//
//   bun apps/web/scripts/backdrop-art/render-backdrop-art.ts --out <dir>
//
// Writes <dir>/<slug>.webp (512 x 512, a full square) for
// public/avatars/backdrop and <dir>/review.png, all of them as a circle. A
// theme's backdrop is its night picture. A new backdrop or a changed one needs
// a new run (backdrops.test.ts fails while a still is missing). Runs on GitHub
// Actions (.github/workflows/item-art.yml with backdrops=true), as it needs
// Playwright's Chromium.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { AVATAR_PICTURE_SIZE } from "@hype/contracts/avatar-choice";
import { chromium } from "@playwright/test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { BackdropArt } from "@/components/flair/art";
import { flairSlug } from "@/components/flair/flair-model";
import { readStylesheet } from "@/lib/read-stylesheet";
import { allBackdrops } from "./all-backdrops";

const at = process.argv.indexOf("--out");
const out = at > 0 ? (process.argv[at + 1] ?? "") : "";
if (!out) {
	throw new Error("usage: render-backdrop-art.ts --out <dir>");
}

const web = join(import.meta.dir, "../..");
/** The backdrop as the site draws it, at 4 file pixels per CSS pixel. */
const SCALE = 4;
const STAGE = AVATAR_PICTURE_SIZE / SCALE;
const THEME_PICTURE = /url\("(\/themes\/[^"]+\/backdrop-[^"]+\.webp)"\)/g;

/** The page has no address, so the pictures of the themes go in as data. */
const css = [
	"../../../packages/ui/src/styles/titan-accent.css",
	"flair.css",
	"flair-warpaints.css",
	"flair-themes.css",
	"flair-theme-looks.css",
	"themes/index.css",
	"backdrops.css",
]
	.map((file) => readStylesheet(join(web, "src", file)))
	.join("\n")
	.replace(THEME_PICTURE, (_url, path: string) => {
		const data = readFileSync(join(web, "public", path)).toString("base64");
		return `url("data:image/webp;base64,${data}")`;
	});

mkdirSync(out, { recursive: true });
const browser = await chromium.launch();
try {
	const context = await browser.newContext({
		deviceScaleFactor: SCALE,
		reducedMotion: "reduce",
		viewport: { height: STAGE, width: STAGE },
	});
	const page = await context.newPage();
	page.on("pageerror", (e) => console.error(e));
	await page.setContent(`<html class="dark"><style>
${css}
html,body{margin:0;background:transparent}
#stage{--backdrop-radius:0;position:relative;width:${STAGE}px;height:${STAGE}px;overflow:hidden}
</style><div id="stage"></div></html>`);

	const drawn: { id: string; src: string }[] = [];
	for (const id of allBackdrops()) {
		const html = renderToStaticMarkup(createElement(BackdropArt, { id }));
		// biome-ignore lint/performance/noAwaitInLoops: one page draws them all.
		await page.evaluate((markup) => {
			(document.getElementById("stage") as HTMLElement).innerHTML = markup;
		}, html);
		const png = await page
			.locator("#stage")
			.screenshot({ animations: "disabled", omitBackground: true });
		const { empty, src } = await page.evaluate(
			async (from) => {
				const image = new Image();
				image.src = from;
				await image.decode();
				const canvas = document.createElement("canvas");
				canvas.width = image.width;
				canvas.height = image.height;
				const draw = canvas.getContext("2d") as CanvasRenderingContext2D;
				draw.drawImage(image, 0, 0);
				const { data } = draw.getImageData(0, 0, image.width, image.height);
				return {
					empty: data.every((value) => value === 0),
					src: canvas.toDataURL("image/webp", 0.9),
				};
			},
			`data:image/png;base64,${png.toString("base64")}`
		);
		if (empty) {
			throw new Error(`${id}: nothing drawn`);
		}
		const bytes = Buffer.from(src.slice(src.indexOf(",") + 1), "base64");
		writeFileSync(join(out, `${flairSlug(id)}.webp`), bytes);
		console.log(`${id}  ${(bytes.length / 1024).toFixed(1)} KB`);
		drawn.push({ id, src });
	}

	const sheet = await browser.newPage({
		viewport: { height: 900, width: 1600 },
	});
	const tiles = drawn
		.map(
			({ id, src }) =>
				`<figure><img src="${src}"><figcaption>${id}</figcaption></figure>`
		)
		.join("");
	await sheet.setContent(`<style>
body{margin:12px;background:#15181d;color:#fff;font:12px sans-serif;display:grid;grid-template-columns:repeat(8,1fr);gap:8px}
figure{margin:0;text-align:center}
img{width:100%;border-radius:50%}
</style>${tiles}`);
	await sheet.screenshot({ fullPage: true, path: join(out, "review.png") });
	console.log(`${drawn.length} backdrops`);
} finally {
	await browser.close();
}
