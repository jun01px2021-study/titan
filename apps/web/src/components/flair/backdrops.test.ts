import { describe, expect, test } from "bun:test";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { FLAIR_KINDS, flairOfKind } from "@hype/contracts/flair-catalog";
import {
	bannerClass,
	flairSlug,
	nameStyleClass,
} from "@/components/flair/flair-model";
import { readStylesheet } from "@/lib/read-stylesheet";
import { allBackdrops } from "../../../scripts/backdrop-art/all-backdrops";

const NETWORK_URL_RE = /url\(["']?https?:/;

const css = [
	"flair.css",
	"flair-warpaints.css",
	"flair-theme-looks.css",
	"themes/index.css",
	"backdrops.css",
]
	.map((f) => readStylesheet(join(import.meta.dir, "..", "..", f)))
	.join("\n");

describe("avatar backdrops", () => {
	test("every backdrop in the catalogue has a drawing in the CSS", () => {
		for (const item of flairOfKind("backdrop")) {
			expect(css).toContain(`.flair-backdrop--${flairSlug(item.id)}`);
		}
	});

	// The server draws a Titan 3D avatar on it (services/core/avatar-look.ts).
	// Missing: run the "Item art" workflow with `backdrops` and commit the file.
	test("every backdrop, of the themes too, has a still picture (#1833)", () => {
		const stills = join(import.meta.dir, "../../../public/avatars/backdrop");
		const missing = allBackdrops().filter(
			(id) => !existsSync(join(stills, `${flairSlug(id)}.webp`))
		);
		expect(missing).toEqual([]);
	});

	test("animated backdrops have a rule for their motion", () => {
		for (const item of flairOfKind("backdrop").filter((i) => i.animated)) {
			expect(css).toContain(
				`.flair-backdrop--${flairSlug(item.id)}.flair-anim`
			);
		}
	});

	test("moving banners and name styles have a rule for their motion", () => {
		for (const kind of ["banner", "nameStyle"] as const) {
			const prefix = kind === "banner" ? "flair-banner" : "flair-name";
			// A drawn look brings its motion with it (drawn-looks.test.tsx).
			for (const item of flairOfKind(kind).filter(
				(i) => i.animated && !i.drawing
			)) {
				expect(css).toContain(`.${prefix}--${flairSlug(item.id)}.flair-anim`);
			}
		}
	});

	test("every kind has at least one moving item", () => {
		// The first site themes on sale are still ones (#1784).
		for (const kind of FLAIR_KINDS.filter((k) => k !== "siteTheme")) {
			expect(flairOfKind(kind).some((i) => i.animated)).toBe(true);
		}
	});

	test("moving banners and name styles get the motion class", () => {
		expect(bannerClass("banner-searchlights")).toContain("flair-anim");
		expect(nameStyleClass("name-shine")).toContain("flair-anim");
		expect(bannerClass("banner-dots")).not.toContain("flair-anim");
	});

	test("war paints load nothing from the network", () => {
		const warpaints = readFileSync(
			new URL("../../flair-warpaints.css", import.meta.url),
			"utf8"
		);
		expect(warpaints).not.toMatch(NETWORK_URL_RE);
	});
});
