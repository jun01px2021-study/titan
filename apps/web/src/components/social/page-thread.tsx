"use client";

import dynamic from "next/dynamic";

/**
 * The comments of a page that is no post (#1636): an event, a map, a
 * coinflip. The same thread as under a post. It loads after the page, so a
 * running coin flip or Jackpot does not wait for it.
 */
export const PageThread = dynamic(
	() => import("./page-thread-body").then((m) => m.PageThreadBody),
	{ ssr: false }
);
