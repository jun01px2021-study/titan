// A profile's header asks for the picture that shows with the HTML (#1459): a
// CSS background is found late, and then waits behind every script.
import { expect, test } from "bun:test";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { DRAWN_THEMES, themePieceId } from "@hype/contracts/flair-catalog";
import { Glob } from "bun";
import type { ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import {
	DEFAULT_BANNER,
	ProfileBanner,
} from "@/components/flair/profile-banner";

const PRELOAD = /<link rel="preload"[^>]*>/g;
const HREF = /href="([^"]+)"/;
const HIDDEN_UNDER =
	/<span[^>]* hidden [^>]*data-flair-under=""[^>]*titan-hq\.webp/;
const PRELOAD_IMPORT = /import \{[^}]*\bpreload\b[^}]*\} from "react-dom"/;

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

test("the background a theme's banner covers waits, hidden, under it", () => {
	for (const theme of DRAWN_THEMES) {
		const covered = renderToStaticMarkup(
			<ProfileBanner flair={{ banner: themePieceId(theme.id, "banner") }} />
		);
		expect(covered.split(DEFAULT_BANNER)).toHaveLength(2);
		expect(covered).toMatch(HIDDEN_UNDER);
	}
	expect(renderToStaticMarkup(<ProfileBanner />)).not.toMatch(HIDDEN_UNDER);
});

test("a banner that is not the page's header asks for nothing", () => {
	expect(asked(<ProfileBanner />)).toEqual([]);
});

// In a server component `preload` lands at the end of the page, after every
// script: the picture is asked for no sooner than without it.
test("only client components call preload", () => {
	const late: string[] = [];
	for (const root of ["../../../src", "../../../../../packages/site/src"]) {
		const cwd = fileURLToPath(new URL(root, import.meta.url));
		for (const file of new Glob("**/*.tsx").scanSync({ cwd })) {
			const code = readFileSync(join(cwd, file), "utf8");
			if (PRELOAD_IMPORT.test(code) && !code.startsWith('"use client"')) {
				late.push(file);
			}
		}
	}
	expect(late).toEqual([]);
});
