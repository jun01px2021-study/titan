"use client";

// The HUD builder comes as its own chunk: the board draws every screen of
// the HUD, so the page's first load carries only the shell and the waiting
// fills (HudWaiting) in their places.

import dynamic from "next/dynamic";

import { HudWaiting } from "@/components/tf2/hud/hud-waiting";

export const HudBuilderLazy = dynamic(
	() => import("./web-hud-builder").then((m) => m.WebHudBuilder),
	{ loading: () => <HudWaiting />, ssr: false }
);
