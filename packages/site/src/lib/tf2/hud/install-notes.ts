// What a player does with a finished HUD: where a downloaded folder goes, and
// the console settings this layout needs. The HUD itself holds only TF2's
// files, so the page says it.

import type { HudLayout } from "@hype/tf-hud";

const INSTALL =
	"Unzip it into tf/custom, take any other HUD out of that folder, and restart TF2.";
const CROSSHAIR =
	"This HUD has its own crosshair. Type crosshair 0 in the console to hide TF2's.";
const SEE_THROUGH =
	"See-through viewmodels need DirectX 9 (mat_dxlevel 95 or higher) and r_drawviewmodel 1.";

/** The console settings this layout needs. */
export function layoutNotes(layout: HudLayout): string[] {
	const crosshair = layout.screens.game?.elements.crosshair;
	return [
		...(crosshair && crosshair.visible !== false ? [CROSSHAIR] : []),
		...(layout.toggles.transparent ? [SEE_THROUGH] : []),
	];
}

/** For a HUD that was downloaded as a zip. */
export function installNotes(layout: HudLayout): string[] {
	return [INSTALL, ...layoutNotes(layout)];
}
