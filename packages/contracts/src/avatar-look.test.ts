import { describe, expect, test } from "bun:test";

import { lookKey, smallSheetKey, titanLook } from "./avatar-look";

const UPLOAD = "0123456789abcdef0123456789abcdef";
const SHEET = "fedcba9876543210fedcba9876543210";
const MEDIA = "https://media.example.test";

describe("a Titan 3D avatar's pictures", () => {
	test("the key names the cut, the team and the backdrop", () => {
		expect(lookKey(UPLOAD, "blu", "backdrop-folded-steel")).toBe(
			`looks/${UPLOAD}/blu-folded-steel.webp`
		);
		expect(lookKey(UPLOAD, "red", "backdrop-theme-midnight")).toBe(
			`looks/${UPLOAD}/red-theme-midnight.webp`
		);
		expect(lookKey(UPLOAD, "red")).toBe(`looks/${UPLOAD}/red-wall.webp`);
	});

	test("the address of a drawn picture leads back to the cut", () => {
		for (const backdrop of ["backdrop-stage", undefined]) {
			expect(titanLook(`${MEDIA}/${lookKey(UPLOAD, "blu", backdrop)}`)).toEqual(
				{
					backdrop,
					cut: `${MEDIA}/uploads/${UPLOAD}.webp`,
					team: "blu",
				}
			);
		}
	});

	test("the address of an avatar that moves names its sheet too", () => {
		const film = { frames: 48, ms: 4100, upload: SHEET };
		const key = lookKey(UPLOAD, "red", "backdrop-stage", film);
		expect(key).toBe(`looks/${UPLOAD}/red-stage.${SHEET}-48-41.webp`);
		expect(titanLook(`${MEDIA}/${key}`)).toEqual({
			backdrop: "backdrop-stage",
			cut: `${MEDIA}/uploads/${UPLOAD}.webp`,
			motion: {
				frames: 48,
				ms: 4100,
				sheet: `${MEDIA}/uploads/${SHEET}.webp`,
				small: `${MEDIA}/looks/${UPLOAD}/small-${SHEET}.webp`,
			},
			team: "red",
		});
	});

	test("any other picture is no look", () => {
		for (const address of [
			null,
			undefined,
			"",
			`${MEDIA}/uploads/${UPLOAD}.webp`,
			"https://avatars.steamstatic.com/abc_full.jpg",
			`${MEDIA}/looks/nope/red-wall.webp`,
			`${MEDIA}/looks/${UPLOAD}/green-wall.webp`,
			`${MEDIA}/looks/${UPLOAD}/red-wall.${SHEET}.webp`,
			`${MEDIA}/looks/${UPLOAD}/red-wall.nope-48-41.webp`,
			`${MEDIA}/${smallSheetKey(UPLOAD, SHEET)}`,
		]) {
			expect(titanLook(address)).toBeNull();
		}
	});
});
