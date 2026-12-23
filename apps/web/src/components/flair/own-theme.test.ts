// A member's own theme (#1783) only points at pictures the site has, and
// brings every colour flair-theme-own.css reads.
import { describe, expect, test } from "bun:test";
import { existsSync, readFileSync } from "node:fs";
import {
	READY_SCENES,
	readyScenePath,
	THEME_MOTIONS,
} from "@hype/contracts/theme-look";

import {
	MOTION_LAYERS,
	ownThemeColours,
	sceneVars,
} from "@/components/flair/own-theme";
import { layerFiles } from "./theme-scene";

const inPublic = (path: string) =>
	existsSync(new URL(`../../../public${path}`, import.meta.url));
const css = readFileSync(
	new URL("../../flair-theme-own.css", import.meta.url),
	"utf8"
);
const PALETTE = {
	button: "#ffc46b",
	card: "#1d2230",
	page: "#10131c",
	text: "#f2f4fa",
};
const CROP = { x: 20, y: 80, zoom: 2 };

describe("own theme", () => {
	test("every ready-made scene and moving layer has its pictures", () => {
		const scenes = READY_SCENES.flatMap((scene) => [
			readyScenePath(scene),
			readyScenePath(scene, "phone"),
		]);
		const layers = THEME_MOTIONS.flatMap((motion) =>
			MOTION_LAYERS[motion].flatMap(({ layer, slug }) =>
				Object.values(layerFiles(slug, layer, false))
			)
		);
		expect([...scenes, ...layers].filter((path) => !inPublic(path))).toEqual(
			[]
		);
	});

	test("sets every colour the stylesheet reads", () => {
		const set = Object.keys(ownThemeColours({ day: PALETTE, night: PALETTE }));
		const read = [...css.matchAll(/var\((--(?:day|night)-[a-z]+)\)/g)].map(
			(match) => match[1] ?? ""
		);
		expect(read).toHaveLength(set.length);
		expect(read.sort()).toEqual(set.sort());
	});

	test("a picture keeps its point in view, on a phone its own", () => {
		const url = "https://media.titan.tf/uploads/a.webp";
		const vars = sceneVars({
			desktop: CROP,
			kind: "picture",
			phone: { ...CROP, zoom: 1 },
			upload: "a",
			url,
		});
		expect(vars).toMatchObject({
			"--at": "20% 80%",
			"--at-phone": "20% 80%",
			"--picture": `url("${url}")`,
			"--zoom": "2",
			"--zoom-phone": "1",
		});
	});

	test("a blend and a shop theme's scene", () => {
		const blend = { from: "#000000", to: "#ffffff" };
		expect(
			sceneVars({ angle: 90, day: blend, kind: "blend", night: blend })
		).toMatchObject({ "--day": "linear-gradient(90deg, #000000, #ffffff)" });
		expect(sceneVars({ kind: "theme", theme: "theme-mvm" })).toMatchObject({
			"--night-phone": 'url("/themes/mvm/night-phone.webp")',
		});
	});
});
