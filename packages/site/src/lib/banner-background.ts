import type { CSSProperties } from "react";

import { bannerSrc } from "@/lib/art-src";

/**
 * Pixels across for a phone (320 to 450 CSS pixels wide) and for a plain
 * screen, where a banner in the feed is about 720.
 */
const SMALL_SCREEN = 900;

const cssVar = (url: string) => `url(${JSON.stringify(url)})`;

/**
 * A banner as the background of a box `css` CSS pixels wide at most (#1459).
 * Phones and plain screens get a small copy, wide sharp screens one of twice
 * the box: a CSS background has no `srcSet`, and the browser loads only the
 * one that applies. Merge `className` with the box's own classes.
 */
export function bannerBackground(
	url: string,
	css: number
): { className: string; style: CSSProperties } {
	const wide = css * 2;
	return {
		className:
			"bg-(image:--pic) [@media_(min-width:32rem)_and_(min-resolution:1.4dppx)]:bg-(image:--pic-2x)",
		style: {
			"--pic": cssVar(bannerSrc(url, Math.min(wide, SMALL_SCREEN))),
			"--pic-2x": cssVar(bannerSrc(url, wide)),
		} as CSSProperties,
	};
}
