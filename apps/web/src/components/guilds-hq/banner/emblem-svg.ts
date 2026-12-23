import { EMBLEM_ART, isEmblem } from "./emblems";

/** Room round the 48 grid for the emblems that are turned and enlarged. */
const PAD = 3;
const BOX = `x="${-PAD}" y="${-PAD}" width="${48 + PAD * 2}" height="${48 + PAD * 2}"`;

/**
 * An emblem as a picture of one colour, for the trophies' engraving: the
 * shape solid, its inner lines cut out. Unknown emblems are the shield, as on
 * the banner.
 */
export function emblemSvg(emblem: string): string {
	const { parts, transform } = EMBLEM_ART[isEmblem(emblem) ? emblem : "shield"];
	// Shapes first, then the lines over them, white keeps and black cuts.
	const paths = [...parts]
		.sort((a, b) => Number(a.line ?? false) - Number(b.line ?? false))
		.map(({ d, line, stroke }) => {
			const ink = line ? "#000" : "#fff";
			const paint = stroke
				? `fill="none" stroke="${ink}" stroke-width="${stroke}"`
				: `fill="${ink}"`;
			return `<path d="${d}" ${paint}/>`;
		})
		.join("");
	const turn = transform ? ` transform="${transform}"` : "";
	return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${-PAD} ${-PAD} ${48 + PAD * 2} ${48 + PAD * 2}" width="256" height="256"><mask id="m" maskUnits="userSpaceOnUse" ${BOX}><g stroke-linejoin="round"${turn}>${paths}</g></mask><rect ${BOX} mask="url(#m)"/></svg>`;
}
