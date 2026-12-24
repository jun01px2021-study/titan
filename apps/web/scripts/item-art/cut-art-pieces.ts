// Cuts the pictures of an artwork's items (#301): the nine jigsaw pieces and
// the finished artwork in a gold frame, each with its 256px copy for tiles,
// and the whole picture for the page. The cut is @hype/contracts/art-jigsaw.
//   cd apps/web && bun scripts/item-art/cut-art-pieces.ts <artwork id> <picture>
// The picture is a 16:9 original, 1440 x 810 or larger. With --out <dir> it all
// goes under <dir>, to look at first. Credit it in public/art/jigsaws/CREDITS.md.
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import {
	JIGSAW_HEIGHT,
	JIGSAW_PIECES,
	JIGSAW_WIDTH,
} from "@hype/contracts/art-jigsaw";
import sharp from "sharp";

const SIDE = 512;
const THUMB = 256;
const FRAME = 22;

const [id, picture, flag, dir] = process.argv.slice(2);
if (!(id && picture)) {
	throw new Error("cut-art-pieces.ts <artwork id> <picture> [--out <dir>]");
}
const art =
	flag === "--out" && dir ? dir : join(import.meta.dir, "../../public/art");
for (const folder of ["items", "items-256", "jigsaws"]) {
	mkdirSync(join(art, folder), { recursive: true });
}

const whole = await sharp(picture)
	.resize(JIGSAW_WIDTH, JIGSAW_HEIGHT, { fit: "cover" })
	.png()
	.toBuffer();
await sharp(whole)
	.webp({ quality: 84 })
	.toFile(join(art, `jigsaws/${id}.webp`));

/** Writes a square item picture and its copy for tiles. */
async function writeItem(name: string, svg: string) {
	const png = await sharp(Buffer.from(svg), { unlimited: true })
		.resize(SIDE, SIDE)
		.png()
		.toBuffer();
	await sharp(png)
		.webp({ quality: 86 })
		.toFile(join(art, `items/${name}.webp`));
	await sharp(png)
		.resize(THUMB, THUMB)
		.webp({ quality: 84 })
		.toFile(join(art, `items-256/${name}.webp`));
}

const data = `data:image/png;base64,${whole.toString("base64")}`;
const image = `<image href="${data}" width="${JIGSAW_WIDTH}" height="${JIGSAW_HEIGHT}"/>`;

const pieces = JIGSAW_PIECES.map(({ box, centre, path }, index) => {
	const side = box.width;
	const view = `${centre.x - side / 2} ${centre.y - side / 2} ${side} ${side}`;
	// The thickness of the cardboard, the picture, then light on the cut edge.
	return writeItem(
		`art-${id}-${index + 1}`,
		`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${view}" width="${SIDE}" height="${SIDE}">
			<defs>
				<clipPath id="cut"><path d="${path}"/></clipPath>
				<linearGradient id="light" x1="0" y1="0" x2="1" y2="1">
					<stop offset="0" stop-color="#fff" stop-opacity=".75"/>
					<stop offset=".45" stop-color="#fff" stop-opacity=".08"/>
					<stop offset="1" stop-color="#000" stop-opacity=".55"/>
				</linearGradient>
			</defs>
			<path d="${path}" fill="#1b130c" opacity=".45" transform="translate(7 12)"/>
			<path d="${path}" fill="#8a6f4e" transform="translate(4 7)"/>
			<g clip-path="url(#cut)">
				${image}
				<path d="${path}" fill="none" stroke="url(#light)" stroke-width="9"/>
			</g>
		</svg>`
	);
});

const width = SIDE - FRAME * 2 - 16;
const inner = { h: (width * JIGSAW_HEIGHT) / JIGSAW_WIDTH, w: width };
const at = { x: (SIDE - inner.w) / 2, y: (SIDE - inner.h) / 2 };
const frame = (grow: number, fill: string) =>
	`<rect x="${at.x - grow}" y="${at.y - grow}" width="${inner.w + grow * 2}" height="${inner.h + grow * 2}" rx="${grow / 4}" fill="${fill}"/>`;
const finished = writeItem(
	`art-${id}`,
	`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${SIDE} ${SIDE}" width="${SIDE}" height="${SIDE}">
		<defs>
			<linearGradient id="gold" x1="0" y1="0" x2="1" y2="1">
				<stop offset="0" stop-color="#fff0b3"/>
				<stop offset=".3" stop-color="#d9a13a"/>
				<stop offset=".55" stop-color="#8f5a14"/>
				<stop offset=".8" stop-color="#e8b953"/>
				<stop offset="1" stop-color="#7a4a0e"/>
			</linearGradient>
			<linearGradient id="inside" x1="1" y1="1" x2="0" y2="0">
				<stop offset="0" stop-color="#ffe9a6"/>
				<stop offset="1" stop-color="#7a4a0e"/>
			</linearGradient>
		</defs>
		<g opacity=".4" transform="translate(5 9)">${frame(FRAME, "#120c06")}</g>
		${frame(FRAME, "url(#gold)")}
		${frame(8, "url(#inside)")}
		${frame(3, "#1c1209")}
		<svg x="${at.x}" y="${at.y}" width="${inner.w}" height="${inner.h}" viewBox="0 0 ${JIGSAW_WIDTH} ${JIGSAW_HEIGHT}">${image}</svg>
	</svg>`
);
await Promise.all([...pieces, finished]);
