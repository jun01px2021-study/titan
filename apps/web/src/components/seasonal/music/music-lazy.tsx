"use client";

/* The music's parts for the page shell (the site layout), each
   loaded after the page shows, so the shell's first load carries none of the
   music (the bundle budget, scripts/webperf/bundle-budget.ts). They show
   nothing on the server anyway: the season and the switch are read on the
   device. */

import dynamic from "next/dynamic";

export const SeasonalMusic = dynamic(
	() => import("./seasonal-music").then((m) => m.SeasonalMusic),
	{ ssr: false }
);
