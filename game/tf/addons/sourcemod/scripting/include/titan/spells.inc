// Halloween spells (titantf/titan#1681): TF2's own cosmetic spells and the game
// attribute that shows each one. The item functions are SPELLS in
// packages/game-contract/src/domains/store/spells.ts, in the same order
// (scripts/game/spells.test.ts compares them).
//
// Attributes and values: items_game.txt, spell tools 8900-8925 (attributes
// 1004-1009); names: https://wiki.teamfortress.com/wiki/Halloween_Spells.
// The game shows them only while its Halloween or full moon holiday is active.
#if defined _titan_spells_included
 #endinput
#endif
#define _titan_spells_included

#include <tf2>
#include <tf2_stocks>

#define TITAN_SPELL_COUNT 26
/** Classes of a kind: 0 = every class, then TFClassType 1-9. */
#define TITAN_SPELL_CLASSES 10

/** The attribute a spell sets: the paint on the cosmetics, every other one on the player. */
enum
{
	TitanSpell_Paint = 0,
	TitanSpell_Footprints,
	TitanSpell_Voice,
	TitanSpell_Pumpkins,
	TitanSpell_Flames,
	TitanSpell_Ghosts,
	TITAN_SPELL_ATTRIBUTES
};

static const char s_sSpellAttributes[TITAN_SPELL_ATTRIBUTES][] = {
	"SPELL: set item tint RGB",
	"SPELL: set Halloween footstep type",
	"SPELL: Halloween voice modulation",
	"SPELL: Halloween pumpkin explosions",
	"SPELL: Halloween green flames",
	"SPELL: Halloween death ghosts"
};

static const char s_sSpellFunctions[TITAN_SPELL_COUNT][] = {
	"Item_SpellBruisedPurpleFootprints",
	"Item_SpellChromaticCorruption",
	"Item_SpellCorpseGrayFootprints",
	"Item_SpellDemomansCadaverousCroak",
	"Item_SpellDieJob",
	"Item_SpellEngineersGravellyGrowl",
	"Item_SpellExorcism",
	"Item_SpellGangreenFootprints",
	"Item_SpellGourdGrenades",
	"Item_SpellHeadlessHorseshoes",
	"Item_SpellHeavysBottomlessBass",
	"Item_SpellMedicsBloodCurdlingBellow",
	"Item_SpellPutrescentPigmentation",
	"Item_SpellPyrosMuffledMoan",
	"Item_SpellRottenOrangeFootprints",
	"Item_SpellScoutsSpectralSnarl",
	"Item_SpellSentryQuadPumpkins",
	"Item_SpellSinisterStaining",
	"Item_SpellSnipersDeepDownunderDrawl",
	"Item_SpellSoldiersBoomingBark",
	"Item_SpellSpectralFlame",
	"Item_SpellSpectralSpectrum",
	"Item_SpellSpysCreepyCroon",
	"Item_SpellSquashRockets",
	"Item_SpellTeamSpiritFootprints",
	"Item_SpellViolentVioletFootprints"
};

static const char s_sSpellNames[TITAN_SPELL_COUNT][] = {
	"Bruised Purple Footprints",
	"Chromatic Corruption",
	"Corpse Gray Footprints",
	"Demoman's Cadaverous Croak",
	"Die Job",
	"Engineer's Gravelly Growl",
	"Exorcism",
	"Gangreen Footprints",
	"Gourd Grenades",
	"Headless Horseshoes",
	"Heavy's Bottomless Bass",
	"Medic's Blood-Curdling Bellow",
	"Putrescent Pigmentation",
	"Pyro's Muffled Moan",
	"Rotten Orange Footprints",
	"Scout's Spectral Snarl",
	"Sentry Quad-Pumpkins",
	"Sinister Staining",
	"Sniper's Deep Downunder Drawl",
	"Soldier's Booming Bark",
	"Spectral Flame",
	"Spectral Spectrum",
	"Spy's Creepy Croon",
	"Squash Rockets",
	"Team Spirit Footprints",
	"Violent Violet Footprints"
};

static const int s_iSpellAttribute[TITAN_SPELL_COUNT] = {
	TitanSpell_Footprints,
	TitanSpell_Paint,
	TitanSpell_Footprints,
	TitanSpell_Voice,
	TitanSpell_Paint,
	TitanSpell_Voice,
	TitanSpell_Ghosts,
	TitanSpell_Footprints,
	TitanSpell_Pumpkins,
	TitanSpell_Footprints,
	TitanSpell_Voice,
	TitanSpell_Voice,
	TitanSpell_Paint,
	TitanSpell_Voice,
	TitanSpell_Footprints,
	TitanSpell_Voice,
	TitanSpell_Pumpkins,
	TitanSpell_Paint,
	TitanSpell_Voice,
	TitanSpell_Voice,
	TitanSpell_Flames,
	TitanSpell_Paint,
	TitanSpell_Voice,
	TitanSpell_Pumpkins,
	TitanSpell_Footprints,
	TitanSpell_Footprints
};

/** The class a spell works on; TFClass_Unknown = every class. */
static const TFClassType s_SpellClass[TITAN_SPELL_COUNT] = {
	TFClass_Unknown,
	TFClass_Unknown,
	TFClass_Unknown,
	TFClass_DemoMan,
	TFClass_Unknown,
	TFClass_Engineer,
	TFClass_Unknown,
	TFClass_Unknown,
	TFClass_DemoMan,
	TFClass_Unknown,
	TFClass_Heavy,
	TFClass_Medic,
	TFClass_Unknown,
	TFClass_Pyro,
	TFClass_Unknown,
	TFClass_Scout,
	TFClass_Engineer,
	TFClass_Unknown,
	TFClass_Sniper,
	TFClass_Soldier,
	TFClass_Pyro,
	TFClass_Unknown,
	TFClass_Spy,
	TFClass_Soldier,
	TFClass_Unknown,
	TFClass_Unknown
};

static const float s_flSpellValue[TITAN_SPELL_COUNT] = {
	8208497.0,
	1.0,
	3100495.0,
	1.0,
	0.0,
	1.0,
	1.0,
	8421376.0,
	1.0,
	2.0,
	1.0,
	1.0,
	2.0,
	1.0,
	13595446.0,
	1.0,
	1.0,
	4.0,
	1.0,
	1.0,
	1.0,
	3.0,
	1.0,
	1.0,
	1.0,
	5322826.0
};

/** The spell of an item function, -1 when it is none. */
stock int TitanSpell_Index(const char[] fn)
{
	if (StrContains(fn, "Item_Spell") != 0)
	{
		return -1;
	}
	for (int i = 0; i < TITAN_SPELL_COUNT; i++)
	{
		if (StrEqual(fn, s_sSpellFunctions[i]))
		{
			return i;
		}
	}
	return -1;
}

stock void TitanSpell_Function(int spell, char[] out, int maxlen)
{
	strcopy(out, maxlen, s_sSpellFunctions[spell]);
}

stock void TitanSpell_Name(int spell, char[] out, int maxlen)
{
	strcopy(out, maxlen, s_sSpellNames[spell]);
}

stock int TitanSpell_Attribute(int spell)
{
	return s_iSpellAttribute[spell];
}

stock void TitanSpell_AttributeName(int attribute, char[] out, int maxlen)
{
	strcopy(out, maxlen, s_sSpellAttributes[attribute]);
}

stock TFClassType TitanSpell_Class(int spell)
{
	return s_SpellClass[spell];
}

stock float TitanSpell_Value(int spell)
{
	return s_flSpellValue[spell];
}

/** One spell of a kind is on at a time: the same attribute for the same class. */
stock bool TitanSpell_SameKind(int a, int b)
{
	return s_iSpellAttribute[a] == s_iSpellAttribute[b] && s_SpellClass[a] == s_SpellClass[b];
}

/** Does the spell show on a player of this class? */
stock bool TitanSpell_WorksOn(int spell, TFClassType class)
{
	return s_SpellClass[spell] == TFClass_Unknown || s_SpellClass[spell] == class;
}

/**
 * Items that use the cosmetic's entity class but are weapons: the Gunboats, the
 * Mantreads, the Ali Baba's Wee Booties, the Bootlegger, the Darwin's Danger
 * Shield and the Cozy Camper.
 */
stock bool TitanSpell_IsWeaponWearable(int definition)
{
	return definition == 133 || definition == 444 || definition == 405 || definition == 608
		|| definition == 231 || definition == 642;
}
