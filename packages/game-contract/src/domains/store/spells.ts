// Store domain: the Halloween spells (#1681). TF2's own cosmetic spells as
// single-use consumables: one use, then on until the player's session ends.
// Re-exported by domains/store.ts. titan-consumables keeps the same functions
// with their game attribute in include/titan/spells.inc.
//
// Names and effects: https://wiki.teamfortress.com/wiki/Halloween_Spells and
// the spell tools 8900-8925 of the game's own items_game.txt.

/**
 * What a spell takes the place of: one spell of a kind is on at a time. All
 * footprints share a kind and so do all paints; every class voice and every
 * weapon spell has its own.
 */
export const SPELL_KINDS = [
	"exorcism",
	"footprints",
	"gourdGrenades",
	"paint",
	"sentryQuadPumpkins",
	"spectralFlame",
	"squashRockets",
	"voiceDemoman",
	"voiceEngineer",
	"voiceHeavy",
	"voiceMedic",
	"voicePyro",
	"voiceScout",
	"voiceSniper",
	"voiceSoldier",
	"voiceSpy",
] as const;
export type SpellKind = (typeof SPELL_KINDS)[number];

export interface SpellDef {
	/** Item function (type `Consumable`). */
	readonly function: string;
	readonly kind: SpellKind;
	/** Valve's name of the spell. */
	readonly name: string;
}

/** Every spell, sorted by function. */
export const SPELLS = [
	{
		function: "Item_SpellBruisedPurpleFootprints",
		kind: "footprints",
		name: "Bruised Purple Footprints",
	},
	{
		function: "Item_SpellChromaticCorruption",
		kind: "paint",
		name: "Chromatic Corruption",
	},
	{
		function: "Item_SpellCorpseGrayFootprints",
		kind: "footprints",
		name: "Corpse Gray Footprints",
	},
	{
		function: "Item_SpellDemomansCadaverousCroak",
		kind: "voiceDemoman",
		name: "Demoman's Cadaverous Croak",
	},
	{ function: "Item_SpellDieJob", kind: "paint", name: "Die Job" },
	{
		function: "Item_SpellEngineersGravellyGrowl",
		kind: "voiceEngineer",
		name: "Engineer's Gravelly Growl",
	},
	{ function: "Item_SpellExorcism", kind: "exorcism", name: "Exorcism" },
	{
		function: "Item_SpellGangreenFootprints",
		kind: "footprints",
		name: "Gangreen Footprints",
	},
	{
		function: "Item_SpellGourdGrenades",
		kind: "gourdGrenades",
		name: "Gourd Grenades",
	},
	{
		function: "Item_SpellHeadlessHorseshoes",
		kind: "footprints",
		name: "Headless Horseshoes",
	},
	{
		function: "Item_SpellHeavysBottomlessBass",
		kind: "voiceHeavy",
		name: "Heavy's Bottomless Bass",
	},
	{
		function: "Item_SpellMedicsBloodCurdlingBellow",
		kind: "voiceMedic",
		name: "Medic's Blood-Curdling Bellow",
	},
	{
		function: "Item_SpellPutrescentPigmentation",
		kind: "paint",
		name: "Putrescent Pigmentation",
	},
	{
		function: "Item_SpellPyrosMuffledMoan",
		kind: "voicePyro",
		name: "Pyro's Muffled Moan",
	},
	{
		function: "Item_SpellRottenOrangeFootprints",
		kind: "footprints",
		name: "Rotten Orange Footprints",
	},
	{
		function: "Item_SpellScoutsSpectralSnarl",
		kind: "voiceScout",
		name: "Scout's Spectral Snarl",
	},
	{
		function: "Item_SpellSentryQuadPumpkins",
		kind: "sentryQuadPumpkins",
		name: "Sentry Quad-Pumpkins",
	},
	{
		function: "Item_SpellSinisterStaining",
		kind: "paint",
		name: "Sinister Staining",
	},
	{
		function: "Item_SpellSnipersDeepDownunderDrawl",
		kind: "voiceSniper",
		name: "Sniper's Deep Downunder Drawl",
	},
	{
		function: "Item_SpellSoldiersBoomingBark",
		kind: "voiceSoldier",
		name: "Soldier's Booming Bark",
	},
	{
		function: "Item_SpellSpectralFlame",
		kind: "spectralFlame",
		name: "Spectral Flame",
	},
	{
		function: "Item_SpellSpectralSpectrum",
		kind: "paint",
		name: "Spectral Spectrum",
	},
	{
		function: "Item_SpellSpysCreepyCroon",
		kind: "voiceSpy",
		name: "Spy's Creepy Croon",
	},
	{
		function: "Item_SpellSquashRockets",
		kind: "squashRockets",
		name: "Squash Rockets",
	},
	{
		function: "Item_SpellTeamSpiritFootprints",
		kind: "footprints",
		name: "Team Spirit Footprints",
	},
	{
		function: "Item_SpellViolentVioletFootprints",
		kind: "footprints",
		name: "Violent Violet Footprints",
	},
] as const satisfies readonly SpellDef[];
export type SpellFunction = (typeof SPELLS)[number]["function"];

/** The spell of an item function, or null. */
export const spellOf = (fn: string): SpellDef | null =>
	SPELLS.find((s) => s.function === fn) ?? null;

/**
 * A session ends when the player has been on none of our servers for longer
 * than this. A map change, a server switch, a crash and a reconnect fit in it.
 */
export const SPELL_SESSION_GRACE_SECONDS = 600;
