// The Halloween spell shop items (#1681): TF2's own cosmetic spells, one use
// each, then on until the player has left our servers (services/game/store/
// spells.ts keeps them, titan-consumables shows them). A spell goes on sale
// when its picture is in apps/web/public and its function in SPELL_PICTURES:
// there are no stand-in pictures. The ensure job writes the ones on sale to the
// catalog; existing rows (and staff edits) stay.
import {
	SPELL_SESSION_GRACE_SECONDS,
	SPELLS,
	type SpellFunction,
	type SpellKind,
} from "@hype/game-contract";

import { ensureReleasedItems, type ReleasedItemDef } from "./released-items";

/** Legacy ids 4160 on in SPELLS order, between the paint cans (4100) and the say sounds (4200). */
export const SPELL_FIRST_ID = 4160;

/** Spells whose picture `art/items/spell-<name>.webp` is made: all of them. A new spell goes on sale with its picture. */
export const SPELL_PICTURES: readonly SpellFunction[] = SPELLS.map(
	(spell) => spell.function
);

/** Prices next to the other consumables: Chat Megaphone 2,999, Deflator 3,999, Party Pack 7,999. */
const TIERS = {
	big: { price: 7999, quality: "Epic" },
	look: { price: 2999, quality: "Uncommon" },
	show: { price: 3999, quality: "Rare" },
} as const satisfies Record<string, Pick<ReleasedItemDef, "price" | "quality">>;

const minutes = SPELL_SESSION_GRACE_SECONDS / 60;
const STAYS = `One use, then on through deaths, class changes, map changes and switching between our servers, until you have left them for ${minutes} minutes.`;
const REFUSED = "Refused and not spent when it cannot be shown.";
const FOOTPRINTS =
	"One footprint spell at a time: you are asked before a new one replaces it.";

/** A spell of one class: it stays on, and shows while its owner plays that class. */
const forClass = (name: string): string =>
	`Use it as the ${name}; it shows whenever you play that class.`;
const voice = (name: string): string =>
	`Your ${name} speaks in a deep, spooky voice. ${forClass(name)}`;

/** What the spell does, by kind. Footprints and paints name their own look. */
const DOES: Record<Exclude<SpellKind, "footprints" | "paint">, string> = {
	exorcism: "A ghost rises from every player you kill. Works on every class.",
	gourdGrenades: `Your grenades and stickybombs burst like Halloween pumpkins. ${forClass("Demoman")}`,
	sentryQuadPumpkins: `Your sentry's rockets burst like Halloween pumpkins. ${forClass("Engineer")}`,
	spectralFlame: `Your flamethrower burns green. ${forClass("Pyro")}`,
	squashRockets: `Your rockets burst like Halloween pumpkins. ${forClass("Soldier")}`,
	voiceDemoman: voice("Demoman"),
	voiceEngineer: voice("Engineer"),
	voiceHeavy: voice("Heavy"),
	voiceMedic: voice("Medic"),
	voicePyro: voice("Pyro"),
	voiceScout: voice("Scout"),
	voiceSniper: voice("Sniper"),
	voiceSoldier: voice("Soldier"),
	voiceSpy: voice("Spy"),
};

const NO_LETTERS = /[^a-z0-9]+/g;
const slugOf = (name: string): string =>
	name.toLowerCase().replaceAll("'", "").replaceAll(NO_LETTERS, "-");

function doesOf(spell: (typeof SPELLS)[number]): string {
	if (spell.kind === "footprints") {
		return `You leave a trail of ${spell.name} where you walk. ${FOOTPRINTS}`;
	}
	if (spell.kind === "paint") {
		return `Paints every paintable cosmetic you wear with ${spell.name}. Use it in a spawn room, with a paintable cosmetic on. One paint spell at a time: you are asked before a new one replaces it.`;
	}
	return DOES[spell.kind];
}

function tierOf(kind: SpellKind): (typeof TIERS)[keyof typeof TIERS] {
	if (kind === "exorcism") {
		return TIERS.big;
	}
	return kind === "footprints" || kind.startsWith("voice")
		? TIERS.look
		: TIERS.show;
}

/** Every spell, in SPELLS order (the row number is the legacy id: a new spell needs its own). */
export const SPELL_ITEMS: readonly ReleasedItemDef[] = SPELLS.map(
	(spell, row): ReleasedItemDef => ({
		description: `${doesOf(spell)} ${STAYS} ${REFUSED}`,
		function: spell.function,
		image: `art/items/spell-${slugOf(spell.name)}.webp`,
		legacyId: SPELL_FIRST_ID + row,
		name: spell.name,
		...tierOf(spell.kind),
		type: "Consumable",
	})
);

/** The spells that have their picture. */
export const spellItemsOnSale = (
	pictures: readonly string[] = SPELL_PICTURES
): ReleasedItemDef[] =>
	SPELL_ITEMS.filter((i) => pictures.includes(i.function));

/** Adds the spells on sale that the catalog is missing. */
export const ensureSpellItems = (
	items: readonly ReleasedItemDef[] = spellItemsOnSale()
): Promise<number> => ensureReleasedItems(items);
