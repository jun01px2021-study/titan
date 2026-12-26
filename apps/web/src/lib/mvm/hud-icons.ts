// The wave bar icons TF2 has for robots (#1303), by the name a ClassIcon key
// takes, for the classes they show.

import { hudPicture } from "./hud-pictures";
import type { BotClass } from "./mission";
import { CLASS_IDS, type FaceLook } from "./robots";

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

/** The class an icon that is not TF2's own names first. */
const CLASS_STARTS: readonly (readonly [string, BotClass])[] = [
	["demo", "Demoman"],
	["engineer", "Engineer"],
	["heavy", "Heavyweapons"],
	["medic", "Medic"],
	["pyro", "Pyro"],
	["scout", "Scout"],
	["sniper", "Sniper"],
	["soldier", "Soldier"],
	["spy", "Spy"],
];

const classNamed = (icon: string) =>
	CLASS_STARTS.find(([start]) => icon.startsWith(start))?.[1];

/** The robot an icon shows, as far as its name says. */
export function hudIconFace(icon: string): FaceLook {
	const name = icon.toLowerCase();
	if (name.startsWith("sentry_buster")) {
		return { giant: true, look: "buster" };
	}
	const botClass = CLASS_OF.get(name) ?? classNamed(name);
	const other = name.startsWith("tank") ? "tank" : "unknown";
	return {
		giant: name.includes("giant"),
		icon: hudPicture(name),
		look: botClass ? CLASS_IDS[botClass] : other,
	};
}

/** "soldier_giant" to "Soldier giant". */
export function hudIconLabel(icon: string): string {
	const words = icon.replaceAll("_", " ");
	return `${words.charAt(0).toUpperCase()}${words.slice(1)}`;
}
