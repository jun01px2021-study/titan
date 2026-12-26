// TF2's own picture of a Halloween boss and of a spell, for the choices of a
// mission file that name one.

import type { ReactNode } from "react";

import { OptionIcon } from "./look";

/** The boss on TF2's achievement for beating it. */
const BOSS_ART: ReadonlySet<string> = new Set(["hhh", "merasmus", "monoculus"]);

/** The spell as TF2's spellbook shows it. */
const SPELL_ART: ReadonlyMap<string, string> = new Map([
	["ball o' bats", "bats"],
	["fireball", "fireball"],
	["healing aura", "overheal"],
	["invisibility", "stealth"],
	["meteor shower", "meteor"],
	["minify", "minify"],
	["pumpkin mirv", "mirv"],
	["summon monoculus", "monoculus"],
	["summon skeletons", "skeletons"],
	["superjump", "superjump"],
	["teleport", "teleport"],
	["tesla bolt", "tesla-bolt"],
]);

/** The picture of a choice in small letters; null for one that is neither. */
export function choiceArt(key: string, word: string): ReactNode {
	if (key === "bosstype" && BOSS_ART.has(word)) {
		return (
			// biome-ignore lint/performance/noImgElement: a small fixed icon from public/, served as it is
			<img
				alt=""
				className="size-6 shrink-0 rounded-md"
				decoding="async"
				draggable={false}
				height={24}
				loading="lazy"
				src={`/hud/tf2/bosses/${word}.webp`}
				width={24}
			/>
		);
	}
	const spell = key === "type" ? SPELL_ART.get(word) : undefined;
	return spell ? (
		<OptionIcon art={`/hud/tf2/spells/${spell}.webp`} group="spell" />
	) : null;
}
