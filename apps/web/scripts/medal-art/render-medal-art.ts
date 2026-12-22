// Renders the item picture of every medal (titan#1078): the collection's own
// 2D drawing (components/inventory/medals/medal-art.tsx) as a file, so every
// place that shows an item by its picture (the item catalog, the shop, the
// Discord bot, the native apps) shows the medal and not a "?".
//
//   bun apps/web/scripts/medal-art/render-medal-art.ts --out <dir>
//
// Writes <dir>/<medal id>.webp (256 x 256, see-through) for public/art/medals
// and <dir>/review.png, all of them on dark and on light. An item is the same
// for every player, so a medal is drawn without the player's own numbers: a
// season medal has the default colours, a season place the last place its
// metal covers. Runs on GitHub Actions (.github/workflows/item-art.yml with
// medals=true), as it needs Playwright's Chromium.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium, type Page } from "@playwright/test";
import { createElement, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { MedalArt2D } from "@/components/inventory/medals/medal-art";
import {
	type Medal,
	medalCollection,
} from "@/components/inventory/medals/medal-catalog";
import { LevelBadge } from "@/components/progression/level-badge";
import { SeasonRankBadge } from "@/components/seasons/season-rank-badge";

const at = process.argv.indexOf("--out");
const out = at > 0 ? (process.argv[at + 1] ?? "") : "";
if (!out) {
	throw new Error("usage: render-medal-art.ts --out <dir>");
}

const web = join(import.meta.dir, "../..");
const css = (file: string) => readFileSync(join(web, file), "utf8");
const font = readFileSync(
	join(web, "src/app/fonts/MonaSans-Variable.woff2")
).toString("base64");

const STAGE = 176;
const PICTURE = 256;
const MARGIN = 8;
const DRAWN = 128;

const STYLE = `<style>
@font-face{font-family:"Mona Sans";src:url(data:font/woff2;base64,${font}) format("woff2");font-weight:200 900;font-stretch:75% 125%}
:root{--font-display:"Mona Sans",sans-serif}
${css("../../packages/ui/src/styles/titan-accent.css")}
${css("src/seasons.css")}
${css("src/level-badges.css")}
*{box-sizing:border-box}
html,body{margin:0;background:transparent;font-family:"Mona Sans",sans-serif}
svg{overflow:visible;display:block}
#stage{width:${STAGE}px;height:${STAGE}px;display:flex;align-items:center;justify-content:center}
</style>`;

/** The last place each season rank metal covers. */
const LAST_PLACE: Record<string, number> = {
	australium: 1,
	bronze: 25,
	gold: 3,
	silver: 10,
	steel: 50,
	tin: 100,
};

/** The first level of the last collector rank: the Completionist's colour. */
const TOP_COLLECTOR_LEVEL = 25;

/** The drawing of a medal as an item: nobody's level, month or season on it. */
function drawing(medal: Medal): ReactElement {
	const { art } = medal;
	if (art.kind === "season-rank") {
		const metal = medal.id.replace("season-rank-", "");
		const rank = LAST_PLACE[metal];
		if (!rank) {
			throw new Error(`no place for the season rank metal ${metal}`);
		}
		// The small badge leaves out the season's name, number and month.
		return createElement(SeasonRankBadge, {
			rank,
			season: { name: "", number: 0, startsAt: "2026-01-01T00:00:00.000Z" },
			size: "sm",
		});
	}
	if (art.kind === "level" && art.level === "pass") {
		return createElement(LevelBadge, {
			kind: "pass",
			level: art.value,
			showNumber: false,
			size: DRAWN,
		});
	}
	if (art.kind === "collector" && art.complete) {
		return createElement(LevelBadge, {
			complete: true,
			kind: art.of,
			level: TOP_COLLECTOR_LEVEL,
			showNumber: false,
			size: DRAWN,
		});
	}
	return createElement(MedalArt2D, { art, size: DRAWN });
}

/** The stage as a see-through PNG, 6 times its size. */
async function shoot(page: Page, html: string): Promise<string> {
	await page.evaluate((markup) => {
		(document.getElementById("stage") as HTMLElement).innerHTML = markup;
	}, html);
	const png = await page
		.locator("#stage")
		.screenshot({ animations: "disabled", omitBackground: true });
	return `data:image/png;base64,${png.toString("base64")}`;
}

/** Cuts the empty space off and fits the drawing in the square picture. */
function fit(page: Page, png: string): Promise<string> {
	return page.evaluate(
		async ({ margin, size, src }) => {
			const image = new Image();
			image.src = src;
			await image.decode();
			const from = document.createElement("canvas");
			from.width = image.width;
			from.height = image.height;
			const read = from.getContext("2d") as CanvasRenderingContext2D;
			read.drawImage(image, 0, 0);
			const { data } = read.getImageData(0, 0, from.width, from.height);
			const box = { bottom: -1, left: from.width, right: -1, top: from.height };
			for (let i = 3; i < data.length; i += 4) {
				if ((data[i] ?? 0) > 12) {
					const pixel = (i - 3) / 4;
					const x = pixel % from.width;
					const y = Math.floor(pixel / from.width);
					box.left = Math.min(box.left, x);
					box.right = Math.max(box.right, x);
					box.top = Math.min(box.top, y);
					box.bottom = Math.max(box.bottom, y);
				}
			}
			if (box.right < 0) {
				return "";
			}
			const w = box.right - box.left + 1;
			const h = box.bottom - box.top + 1;
			const scale = (size - 2 * margin) / Math.max(w, h);
			const to = document.createElement("canvas");
			to.width = size;
			to.height = size;
			const draw = to.getContext("2d") as CanvasRenderingContext2D;
			draw.imageSmoothingQuality = "high";
			draw.drawImage(
				from,
				box.left,
				box.top,
				w,
				h,
				(size - w * scale) / 2,
				(size - h * scale) / 2,
				w * scale,
				h * scale
			);
			return to.toDataURL("image/webp", 0.9);
		},
		{ margin: MARGIN, size: PICTURE, src: png }
	);
}

const medals = medalCollection({
	flair: null,
	levels: null,
	progress: null,
	seasonList: [],
	seasons: null,
	years: null,
}).flatMap((group) => group.medals);

mkdirSync(out, { recursive: true });
const browser = await chromium.launch();
try {
	const context = await browser.newContext({
		deviceScaleFactor: 6,
		reducedMotion: "reduce",
		viewport: { height: STAGE, width: STAGE },
	});
	const page = await context.newPage();
	page.on("pageerror", (e) => console.error(e));
	await page.setContent(`${STYLE}<div id="stage"></div>`);
	await page.evaluate(() => document.fonts.load('800 20px "Mona Sans"'));
	const drawn: { id: string; name: string; src: string }[] = [];
	await medals.reduce(
		(done, medal) =>
			done.then(async () => {
				const html = renderToStaticMarkup(drawing(medal));
				const src = await fit(page, await shoot(page, html));
				if (!src.startsWith("data:image/webp;base64,")) {
					throw new Error(`${medal.id}: nothing drawn`);
				}
				const bytes = Buffer.from(src.slice(src.indexOf(",") + 1), "base64");
				writeFileSync(join(out, `${medal.id}.webp`), bytes);
				console.log(`${medal.id}  ${(bytes.length / 1024).toFixed(1)} KB`);
				drawn.push({ id: medal.id, name: medal.name, src });
			}),
		Promise.resolve()
	);

	const sheet = await browser.newPage({
		viewport: { height: 900, width: 1600 },
	});
	const tiles = drawn
		.map(
			({ id, name, src }) =>
				`<figure><div><img src="${src}"><img class="light" src="${src}"></div><figcaption>${name}<br>${id}</figcaption></figure>`
		)
		.join("");
	await sheet.setContent(`<style>
body{margin:12px;background:#15181d;color:#fff;font:11px sans-serif;display:grid;grid-template-columns:repeat(8,1fr);gap:8px}
figure{margin:0;text-align:center}
div{display:flex}
img{width:50%;background:#15181d}
.light{background:#fff}
</style>${tiles}`);
	await sheet.screenshot({ fullPage: true, path: join(out, "review.png") });
	console.log(`${drawn.length} medals`);
} finally {
	await browser.close();
}
