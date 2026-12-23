// The wave bar icons TF2 has for robots (#1303), by the name a ClassIcon key
// takes, for the classes they show.

import type { BotClass } from "./mission";
import { CLASS_IDS, type RobotFace } from "./robots";

const ICONS: Readonly<Record<BotClass, readonly string[]>> = {
	Demoman: [
		"demo",
		"demo_giant",
		"demo_burst",
		"demoknight",
		"demoknight_samurai",
		"sentry_buster",
	],
	Engineer: ["engineer"],
	Heavyweapons: [
		"heavy",
		"heavy_giant",
		"heavy_shotgun",
		"heavy_deflector",
		"heavy_steelfist",
		"heavy_champ",
		"heavy_gru",
	],
	Medic: ["medic", "medic_giant", "medic_uber"],
	Pyro: ["pyro", "pyro_giant", "pyro_flare"],
	Scout: ["scout", "scout_bat", "scout_bonk", "scout_fan", "scout_giant_fast"],
	Sniper: ["sniper", "sniper_bow", "sniper_jarate"],
	Soldier: [
		"soldier",
		"soldier_giant",
		"soldier_crit",
		"soldier_spammer",
		"soldier_barrage",
		"soldier_burstfire",
		"soldier_buff",
		"soldier_backup",
		"soldier_conch",
	],
	Spy: ["spy"],
};

/** The icons of a class; every icon while the class is not known. */
export const hudIcons = (botClass: BotClass | null): readonly string[] =>
	botClass ? ICONS[botClass] : Object.values(ICONS).flat();

const CLASS_OF: ReadonlyMap<string, BotClass> = new Map(
	(Object.keys(ICONS) as BotClass[]).flatMap((botClass) =>
		ICONS[botClass].map((icon) => [icon, botClass] as const)
	)
);

/** The robot an icon shows. */
export function hudIconFace(icon: string): Pick<RobotFace, "giant" | "look"> {
	const botClass = CLASS_OF.get(icon);
	if (icon === "sentry_buster") {
		return { giant: true, look: "buster" };
	}
	return {
		giant: icon.includes("giant"),
		look: botClass ? CLASS_IDS[botClass] : "unknown",
	};
}

/** "soldier_giant" to "Soldier giant". */
export function hudIconLabel(icon: string): string {
	const words = icon.replaceAll("_", " ");
	return `${words.charAt(0).toUpperCase()}${words.slice(1)}`;
}
