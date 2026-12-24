// Which TF2 animation or effect a Wardrobe item puts on a figure: the item's
// own preview (./wardrobe-models.ts) and the player's figure that wears it
// (components/worn-look/worn-spec.ts) read the same tables. TF2's own effects,
// taunts and poses have no row here: their id says it all
// (@hype/contracts/wardrobe-tf2).

import type { WardrobeLoadout } from "@hype/contracts/wardrobe-catalog";
import {
	effectGroupOf,
	tf2Wardrobe,
	unusualEffectId,
} from "@hype/contracts/wardrobe-tf2";
import {
	type ClassCatalog,
	clipHold,
	type MercSpec,
	outfitFor,
	type StageItem,
	tauntClipsFor,
	type UnusualEffectId,
} from "@hype/tf-stage";

type Act = NonNullable<MercSpec["act"]>;
type PerClass<T> = Partial<Record<MercSpec["cls"], T>>;

/** An act, with what a class plays or holds in its own way. */
type WardrobeAct = Act & {
	clips?: PerClass<Act["clip"]>;
	holds?: PerClass<number>;
};

/**
 * TF2's animations on every class, by their name in the clip library. A
 * stance is one held moment, or a loop that stays in place (the crouch, the
 * raised hand); a taunt and an animated avatar play. At Ease holds the losing
 * team's idle at 0.1: a Soldier's hands hang at the hips until 0.18, then one
 * comes up. Applause holds the clap where all nine have their hands together.
 * Open Arms holds the hug before the run at 0.11, arms out; three classes
 * open theirs at another moment (`holds`).
 */
const WARDROBE_ACTS: Record<string, WardrobeAct> = {
	"avatar-afk": {
		clip: ["menu_idle", "go_melee"],
		clips: {
			engineer: ["menu_idle", "menu_idle", "go_melee"],
			heavy: ["menu_idle", "menu_idle", "go_melee"],
		},
	},
	"avatar-air-five": { clip: "high_five" },
	"avatar-best-of-nine": { clip: "rps_scissors_lose" },
	"avatar-brave-after": { clip: ["scaredy_cat", "cheer_melee"] },
	"avatar-bump-pending": { clip: ["fist_bump_wait", "fist_bump"] },
	"avatar-extra-credit": { clip: "mannrobics_b" },
	"avatar-headfirst": { clip: "skullcracker" },
	"avatar-laugh": { clip: "schadenfreude" },
	"avatar-left-hanging": { clip: ["high_five_wait", "critical_fail"] },
	"avatar-peace-talks": { clip: "peace" },
	"avatar-solo-snap": { clip: "neck_snap" },
	"avatar-tough-crowd": { clip: "killer_joke" },
	"avatar-trophy-speech": { clip: "final_score" },
	"avatar-undefeated": { clip: "rps_rock_win" },
	"avatar-warm-up": { clip: "square_dance_intro" },
	"stance-1": { clip: "loser", hold: 0.1 },
	"stance-2": { clip: "crouch_melee" },
	"stance-3": { clip: "conga", hold: 0.6 },
	"stance-4": { clip: "kazotsky_kick", hold: 0.3 },
	"stance-5": { clip: "commending_clap", hold: 0.55 },
	"stance-6": {
		clip: "bear_hug",
		hold: 0.11,
		holds: { heavy: 0.82, sniper: 0.88, spy: 0.55 },
	},
	"stance-7": { clip: "mannrobics", hold: 0.4 },
	"stance-8": { clip: "high_five_wait" },
	"stance-9": {
		clip: "flippin_flip",
		hold: 0.4,
		holds: { engineer: 0.5, heavy: 0.8, sniper: 0.3 },
	},
	"stance-10": { clip: "flippin_flip", hold: 0.1 },
	"stance-11": { clip: "mannrobics", hold: 0.05 },
	"stance-12": { clip: "rps_start", hold: 0.5 },
	"stance-13": { clip: "mannrobics", hold: 0.7 },
	"stance-14": { clip: "mannrobics", hold: 0.6 },
	"stance-15": {
		clip: "scaredy_cat",
		hold: 0.4,
		holds: {
			demoman: 0.45,
			engineer: 0.3,
			medic: 0.35,
			sniper: 0.35,
			spy: 0.25,
		},
	},
	"stance-16": {
		clip: "critical_fail",
		hold: 0.5,
		holds: {
			demoman: 0.2,
			engineer: 0.2,
			heavy: 0.4,
			scout: 0.4,
			sniper: 0.3,
			soldier: 0.6,
		},
	},
	"stance-17": {
		clip: "second_rate_sorcery",
		hold: 0.3,
		holds: { demoman: 0.2, pyro: 0.2, scout: 0.2, spy: 0.2 },
	},
	"stance-18": { clip: "zoomin_broom", hold: 0.6 },
	"stance-19": { clip: "help_melee", hold: 0.4 },
	"stance-20": { clip: "run_melee_allclass", hold: 0 },
	"taunt-barn-violation": { clip: "square_dance" },
	"taunt-cardio": { clip: "mannrobics" },
	"taunt-dropped-it": { clip: "mourning_mercs" },
	"taunt-frequent-flyer": { clip: "flippin_flipped" },
	"taunt-house-style": {
		clip: "star_spangled_strategy",
		clips: {
			demoman: "true_scotsmans_call",
			engineer: "texas_twirl_em",
			heavy: "soviet_showoff",
			medic: "surgeons_squeezebox",
			pyro: "skating_scorcher",
			scout: "boston_breakdance",
			sniper: "killer_solo",
			spy: "disco_fever",
		},
	},
	"taunt-hr-incident": {
		clip: "maggots_condolence",
		clips: {
			demoman: "dead_manns_drink",
			engineer: "texan_trickshot",
			heavy: "crushing_headache",
			medic: "hippocratic_hypocrite",
			pyro: "cremators_condolences",
			scout: "foul_play",
			sniper: "straight_shooter_tutor",
			spy: "buy_a_life",
		},
	},
	"taunt-indigestion": { clip: "burstchester" },
	"taunt-kazotsky": { clip: "kazotsky_kick" },
	"taunt-load-bearing-air": {
		clip: "buffoons_bivouac",
		clips: {
			demoman: "pooped_deck",
			engineer: "killer_time",
			heavy: "table_flip",
			medic: "time_out_therapy",
			pyro: "roasty_toasty",
			scout: "chair_holder",
			sniper: "shooters_stakeout",
			spy: "luxury_lounge",
		},
	},
	"taunt-no-license": {
		clip: "rocket_jockey",
		clips: {
			demoman: "drunk_manns_cannon",
			engineer: "texas_truckin",
			heavy: "road_rager",
			medic: "mannbulance",
			pyro: "hot_wheeler",
			scout: "homerunners_hobby",
			sniper: "zoomin_broom",
			spy: "travel_agent",
		},
	},
	"taunt-patch-notes": { clip: "unleashed_rage" },
	"taunt-percussive-negotiation": { clip: "yeti_punch" },
	"taunt-protagonist-syndrome": {
		clip: "one_eyed_punt",
		clips: {
			demoman: "woohoo",
			engineer: "bucking_bronco",
			heavy: "ring_king",
			medic: "xray",
			pyro: "gas_blast",
			scout: "showrunners_spirit",
			sniper: "i_see_you",
			spy: "curtain_call",
		},
	},
	"taunt-queue": { clip: "conga" },
	"taunt-unlicensed-wizard": { clip: "second_rate_sorcery" },
};

const UNUSUAL = "unusual-";

/** The moment of a taunt its stance holds, over its length: most start and end
 * with him standing. */
const TAUNT_MOMENT = 0.4;

/** The clip a class stands in with its arms crossed, and its weapon in them. */
const PROUD = "proud";

/** The effect an unusual item puts on: TF2's by its number, or one drawn for
 * the site, which the item is named after (packages/tf-stage's
 * UNUSUAL_EFFECT_IDS; wardrobe-models.test.ts holds the catalogue against
 * them). Undefined for a stance, a taunt or an avatar. */
export const wardrobeEffect = (
	id: string
): UnusualEffectId | number | undefined =>
	unusualEffectId(id) ??
	(id.startsWith(UNUSUAL)
		? (id.slice(UNUSUAL.length) as UnusualEffectId)
		: undefined);

/** What a class does in one of TF2's own taunts or poses; undefined when it
 * can't, or for any other item. */
function tf2Act(id: string, cls: MercSpec["cls"]): Act | undefined {
	const look = tf2Wardrobe(id);
	if (!look || look.kind === "unusual") {
		return;
	}
	if ("clip" in look) {
		return look.only && look.only !== cls ? undefined : { clip: look.clip };
	}
	const clip = tauntClipsFor(look.taunt, cls);
	if (clip.length === 0) {
		return;
	}
	return {
		clip,
		first: true,
		taunt: true,
		...(look.kind === "stance" ? { hold: TAUNT_MOMENT } : {}),
	};
}

/** What a class does in an item; undefined for one that is an effect. */
export function wardrobeAct(id: string, cls: MercSpec["cls"]): Act | undefined {
	const entry = WARDROBE_ACTS[id];
	if (!entry) {
		return tf2Act(id, cls);
	}
	const clip = entry.clips?.[cls] ?? entry.clip;
	const hold = entry.holds?.[cls] ?? entry.hold;
	return hold === undefined ? { clip } : { clip, hold };
}

const onWeapon = (effect: MercSpec["unusual"]): boolean =>
	typeof effect === "number" && effectGroupOf(effect) === "weapon";

/** What a figure of this class does and what burns over it in these items.
 * `armed` is the clip whose weapon he holds in them: one of TF2's own poses, or
 * his proud stand under an effect that burns on the weapon. */
export function wardrobeWorn(
	worn: WardrobeLoadout | undefined,
	cls: MercSpec["cls"]
): Pick<MercSpec, "act" | "unusual"> & { armed?: string } {
	const [done] = [worn?.stance, worn?.taunt, worn?.avatar].flatMap((id) => {
		const act = id && wardrobeAct(id, cls);
		return act ? [{ act, look: tf2Wardrobe(id) }] : [];
	});
	const effect = worn?.unusual ? wardrobeEffect(worn.unusual) : undefined;
	let armed: string | undefined;
	if (done?.look && "clip" in done.look) {
		armed = done.look.clip;
	} else if (!done && onWeapon(effect)) {
		armed = PROUD;
	}
	// With empty hands there is no weapon to burn, as in TF2's taunts.
	const unusual = onWeapon(effect) && !armed ? undefined : effect;
	return {
		...(done ? { act: done.act } : {}),
		...(armed ? { armed } : {}),
		...(unusual ? { unusual } : {}),
	};
}

/** The weapon TF2 puts in his hands in this clip; none for empty hands. */
export function heldItems(
	catalog: ClassCatalog,
	cls: MercSpec["cls"],
	clip: string
): StageItem[] {
	const { avoid, hold, only } = clipHold(cls, clip);
	return hold && hold !== "held"
		? outfitFor(catalog, [], { avoid, only, slot: hold }).items.filter(
				(item) => item.held
			)
		: [];
}
