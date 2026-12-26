"use client";

import dynamic from "next/dynamic";

/**
 * What signed-out visitors get on /loadout: a chunk of its own, so a signed-in
 * player does not download it. The server still draws it.
 */
export const Tf2BuilderTab = dynamic(() =>
	import("./tf2-builder").then((m) => m.Tf2Builder)
);
