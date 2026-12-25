// A profile's header asks for the picture that shows with the HTML (#1459): a
// CSS background is found late, and then waits behind every script.
import { expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { DRAWN_THEMES, themePieceId } from "@hype/contracts/flair-catalog";
import type { ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import {
	DEFAULT_BANNER,
	ProfileBanner,
} from "@/components/flair/profile-banner";

const PRELOAD = /<link rel="preload"[^>]*>/g;
const HREF = /href="([^"]+)"/;

const asked = (banner: ReactElement) =>
	(renderToStaticMarkup(banner).match(PRELOAD) ?? []).map(
		(link) => link.match(HREF)?.[1]
	);

test("without flair it is the background", () => {
	expect(asked(<ProfileBanner preload />)).toEqual([DEFAULT_BANNER]);
});

test("a theme's banner comes instead of the background it covers", () => {
	for (const theme of DRAWN_THEMES) {
		const [first, ...more] = asked(
			<ProfileBanner
				flair={{ banner: themePieceId(theme.id, "banner") }}
				preload
			/>
		);
		expect(first).toEndWith("/banner-night.webp");
		expect(more).toEqual([]);
		expect(
			existsSync(new URL(`../../../public${first}`, import.meta.url))
		).toBe(true);
	}
});

test("a banner that is not the page's header asks for nothing", () => {
	expect(asked(<ProfileBanner />)).toEqual([]);
});
