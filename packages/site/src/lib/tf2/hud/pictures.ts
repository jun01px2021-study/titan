// TF2's own HUD pictures, as the board draws them: which file stands for the
// image a panel names in TF2's files. You play BLU on the board, so a team
// background is the blue one, as the game swaps it. The files are TF2's
// textures turned into webp, in public/hud/tf2 (CREDITS.txt says from where).

import type { TfClass } from "@hype/tf-stage";

import type { BoardPanel } from "./frames";
import { panelKey } from "./layout";

const FOLDER = "/hud/tf2";

/** The address of a picture of the HUD. */
export function pictureUrl(name: string): string {
	return `${FOLDER}/${name}.webp`;
}

/** TF2's image names without their folder. */
const IMAGES: Readonly<Record<string, string>> = {
	ammo_blue_bg: "ammo-blu",
	ammo_red_bg: "ammo-red",
	character_red_bg: "class-blu",
	character_red_bg_clipped: "model-blu",
	color_panel_brown: "color-panel-brown",
	defense_buff_bullet_blue: "resist-blu",
	health_bg: "health-bg",
	health_over_bg: "health-over-bg",
	ico_health_cluster: "uber-cluster",
	medic_charge_blue_bg: "charge-blu",
	misc_ammo_area_blue: "metal-blu",
	misc_ammo_area_horiz1_blue: "meter-blu",
	new_tf2_logo: "logo",
	objectives_flagpanel_bg_left: "flag-left",
	objectives_flagpanel_bg_outline: "flag-outline",
	objectives_flagpanel_bg_playingto: "playing-to",
	objectives_flagpanel_bg_right: "flag-right",
	objectives_timepanel_active_bg: "timer-active",
	objectives_timepanel_blue_bg: "clock-blu",
	score_panel_blue_bg_solid: "score-blu",
	score_panel_red_bg_solid: "score-red",
	team_blue: "team-blu",
	team_red: "team-red",
};

/** Pictures TF2 picks in code, so the file names none. */
const IN_CODE: Readonly<Record<string, string>> = {
	"game:health.cross": "health-color",
	"game:metal.icon": "metal",
};

const FOLDERS = /^.*\//;
const CLASS_IMAGE = /^class_[a-z]+(?:blue|red)$/;
const SPY_IMAGE = "class_spyred";

/** The class names the texture files use. */
const CLASS_FILES: Readonly<Partial<Record<TfClass, string>>> = {
	demoman: "demo",
	engineer: "engi",
};

/** A class as a file name in class/ or portrait/. */
export function classFile(cls: TfClass, team: "blu" | "red"): string {
	return `${CLASS_FILES[cls] ?? cls}-${team}`;
}

/** The picture an image panel shows; nothing for an image TF2 fills at run time. */
export function panelPicture(
	panel: BoardPanel,
	cls: TfClass
): string | undefined {
	const { element, part, screen } = panel.target;
	const image = panel.defaults?.image?.toLowerCase().replace(FOLDERS, "");
	if (image && CLASS_IMAGE.test(image)) {
		return `class/${classFile(image === SPY_IMAGE ? "spy" : cls, "blu")}`;
	}
	return (
		(image ? IMAGES[image] : undefined) ??
		IN_CODE[panelKey(screen, element, part)]
	);
}

/** Images TF2 stretches from their middle: the corners keep their size. */
const CORNERED = new Set([
	"color-panel-blu-more-opaque",
	"color-panel-brown",
	"color-panel-brown-opaque",
	"color-panel-red",
	"color-panel-red-more-opaque",
	"tournament-panel-blu",
	"tournament-panel-brown",
	"tournament-panel-tan",
]);

export function isCornered(name: string): boolean {
	return CORNERED.has(name);
}
