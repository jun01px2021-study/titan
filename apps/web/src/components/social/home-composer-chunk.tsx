"use client";

import dynamic from "next/dynamic";

/**
 * Home's box (./home-composer) as a chunk of its own: the post editor is
 * heavy, and with it the feed's pages were over their size limit. It still
 * renders on the server.
 */
export const HomeComposer = dynamic(() =>
	import("./home-composer").then((m) => m.HomeComposer)
);
