// Drawn looks (#1837): each has a picture of its own in public/looks, made of
// one panel per layer, small enough to load in a list, and none is left over.
import { describe, expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import {
	FLAIR,
	type FlairItem,
	type FlairKind,
} from "@hype/contracts/flair-catalog";
import {
	type FlairDrawing,
	lookMotion,
	lookPicture,
	lookSwarm,
} from "@hype/contracts/flair-drawing";
import { renderToStaticMarkup } from "react-dom/server";

import {
	BannerArt,
	EffectArt,
	FrameArt,
	PlateArt,
	StyledName,
} from "@/components/flair/art";

const LOOKS = new URL("../../../public/looks/", import.meta.url);
const sheet = readFileSync(
	new URL("../../flair-looks.css", import.meta.url),
	"utf8"
);

/** A panel's size, the panels that stand still, and the most bytes in all. */
interface Panel {
	h: number;
	max: number;
	still: number;
	w: number;
}
const PANEL: Partial<Record<FlairKind, Panel>> = {
	banner: { h: 300, max: 20_000, still: 1, w: 1200 },
	effect: { h: 64, max: 6000, still: 0, w: 64 },
	frame: { h: 132, max: 7000, still: 1, w: 132 },
	nameplate: { h: 40, max: 6000, still: 1, w: 320 },
	nameStyle: { h: 32, max: 6000, still: 3, w: 120 },
};

/** Nothing in a picture runs, loads or moves by itself. */
const NOT_STILL =
	/<(?:script|image|text|foreignObject|style|filter|animate)|href="(?!#)|\son\w+=/;
const MOVE_RE = /--move:((?:look|swarm)-[a-z]+) /g;

const DRAWN = FLAIR.filter(
	(i): i is FlairItem & { drawing: FlairDrawing } => i.drawing !== undefined
);

function drawn({ id, kind }: FlairItem): string {
	switch (kind) {
		case "banner":
			return renderToStaticMarkup(<BannerArt id={id} />);
		case "effect":
			return renderToStaticMarkup(<EffectArt id={id} />);
		case "frame":
			return renderToStaticMarkup(<FrameArt id={id} />);
		case "nameStyle":
			return renderToStaticMarkup(<StyledName id={id}>Heavy</StyledName>);
		default:
			return renderToStaticMarkup(<PlateArt id={id} />);
	}
}

/** The layers with a panel: a drifting name slides the letters' own. */
const withPanel = ({ layers }: FlairDrawing) =>
	layers.filter((layer) => lookMotion(layer).move !== "drift");

/** How often a move is drawn: an effect has many of each small picture. */
const timesDrawn = ({ drawing, kind }: (typeof DRAWN)[number]): number =>
	kind === "effect"
		? drawing.layers.reduce((n, layer) => n + lookSwarm(layer).count, 0)
		: drawing.layers.length;

describe("drawn looks", () => {
	test("each has a light picture with a panel for every layer", () => {
		expect(DRAWN.length).toBeGreaterThan(0);
		for (const { drawing, id, kind } of DRAWN) {
			const panel = PANEL[kind];
			if (!panel) {
				throw new Error(`${id}: a ${kind} has no panel size`);
			}
			const svg = readFileSync(new URL(`${id}.svg`, LOOKS), "utf8");
			const height = panel.h * (withPanel(drawing).length + panel.still);
			expect(svg).toContain(`viewBox="0 0 ${panel.w} ${height}"`);
			expect({ id, light: svg.length <= panel.max }).toEqual({
				id,
				light: true,
			});
			expect(svg).not.toMatch(NOT_STILL);
		}
	});

	test("no picture is left without its look", () => {
		const files = readdirSync(LOOKS).filter((f) => f.endsWith(".svg"));
		expect(files.sort()).toEqual(DRAWN.map(({ id }) => `${id}.svg`).sort());
	});

	test("every layer is drawn, with a move the sheet has", () => {
		for (const item of DRAWN) {
			const html = drawn(item);
			expect(html).toContain(lookPicture(item.id));
			const moves = [...html.matchAll(MOVE_RE)].map((m) => m[1]);
			expect({ id: item.id, layers: moves.length }).toEqual({
				id: item.id,
				layers: timesDrawn(item),
			});
			for (const move of new Set(moves)) {
				expect(sheet).toContain(`@keyframes ${move} {`);
			}
		}
	});

	test("an effect stays light: few pictures, small ones", () => {
		for (const { drawing, id } of DRAWN.filter((i) => i.kind === "effect")) {
			const swarms = drawing.layers.map(lookSwarm);
			const count = swarms.reduce((n, s) => n + s.count, 0);
			expect({ id, light: count > 0 && count <= 32 }).toEqual({
				id,
				light: true,
			});
			for (const { size } of swarms) {
				expect(size).toBeGreaterThanOrEqual(8);
				expect(size).toBeLessThanOrEqual(72);
			}
		}
	});

	test("layers turn slowly enough to look at", () => {
		for (const { drawing } of DRAWN) {
			for (const layer of drawing.layers) {
				expect(
					Number.parseFloat(lookMotion(layer).time)
				).toBeGreaterThanOrEqual(1);
			}
		}
	});
});
