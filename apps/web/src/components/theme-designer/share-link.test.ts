/// <reference types="bun" />
// A design copied by its link (#1835).
import { expect, test } from "bun:test";
import type { ThemeLook } from "@hype/contracts/theme-look";

import { READY_DESIGNS } from "./ready-designs";
import { designHash, designOfHash } from "./share-link";

const UPLOAD = "0123456789abcdef0123456789abcdef";
const CROP = { x: 50, y: 50, zoom: 1 };

test("every ready design comes back from its link as it was", async () => {
	const back = await Promise.all(
		READY_DESIGNS.map(async (design) => designOfHash(await designHash(design)))
	);
	expect(back).toEqual([...READY_DESIGNS]);
});

test("a link stays short enough for a chat message", async () => {
	const links = await Promise.all(READY_DESIGNS.map(designHash));
	expect(Math.max(...links.map(({ length }) => length))).toBeLessThan(1500);
});

test("your own picture is not in the link", async () => {
	const [{ look: ready } = { look: undefined }] = READY_DESIGNS;
	const look = {
		...ready,
		scene: {
			desktop: CROP,
			kind: "picture",
			phone: CROP,
			upload: UPLOAD,
			url: `https://titan.tf/uploads/${UPLOAD}.webp`,
		},
	} as ThemeLook;
	const back = await designOfHash(await designHash({ look, name: "Mine" }));
	expect(back?.look.scene.kind).toBe("blend");
	expect(JSON.stringify(back)).not.toContain(UPLOAD);
});

test("a broken link is no design", async () => {
	const broken = ["", "#design=", "#design=abc", "#design=<b>", "#other"];
	expect(await Promise.all(broken.map(designOfHash))).toEqual(
		broken.map(() => null)
	);
});
