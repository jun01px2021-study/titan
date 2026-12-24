// Tests of the rarity of a custom weapon (titan/weapon-rarity, #1656): the score
// of its stats, what the tier and a Legend make of it, its names and colours.
// The same weapons are in apps/server/src/services/inventory/weapon-rarity.test.ts.
#pragma semicolon 1
#pragma newdecls required

#include <sourcemod>

#include "harness.sp"
#include <titan/common/hudplace>
#include <titan/weapon-rarity>

public Plugin myinfo =
{
	name = "Titan tests: weapon rarity",
	author = "Titan",
	description = "SourceMod tests of titan/weapon-rarity",
	version = "1.0.0",
	url = "https://titan.tf"
};

public void OnPluginStart()
{
	Tests_Begin("titan-weapon-rarity");
	Tests_Run("TitanRarity_Steps", Test_Steps);
	Tests_Run("a normal weapon", Test_Normal);
	Tests_Run("strong weapons", Test_Strong);
	Tests_Run("weak and mixed weapons", Test_Weak);
	Tests_Run("TitanRarity_OfScore", Test_OfScore);
	Tests_Run("TitanRarity_OfWeapon", Test_OfWeapon);
	Tests_Run("names", Test_Names);
	Tests_Run("colours", Test_Colors);
	Tests_Run("items the site names", Test_PaintNamed);
	Tests_Run("items in a finished line", Test_PaintIn);
	Tests_Run("the place of the name on the screen", Test_Place);
	Tests_End();
}

/** The rarity of a Base weapon with these stats, by name. */
static void RarityOf(const int[] attrs, const float[] values, int count, char[] name, int maxlen)
{
	TitanRarity_Name(TitanRarity_OfWeapon(TitanWeaponTier_Base, false, attrs, values, count), name, maxlen);
}

static bool Near(float value, float want)
{
	return FloatAbs(value - want) < 0.01;
}

void Test_Steps()
{
	AssertTrue("twice the damage", Near(TitanRarity_Steps(TITAN_SCORE_UP, 2.0), 1.0));
	AssertTrue("half the damage", Near(TitanRarity_Steps(TITAN_SCORE_UP, 0.5), -1.0));
	AssertTrue("half the time", Near(TitanRarity_Steps(TITAN_SCORE_DOWN, 0.5), 1.0));
	AssertTrue("no time at all", TitanRarity_Steps(TITAN_SCORE_DOWN, 0.0) == TITAN_SCORE_STEPS);
	AssertTrue("no damage at all", TitanRarity_Steps(TITAN_SCORE_UP, 0.0) == -TITAN_SCORE_STEPS);
	AssertTrue("never more than three", TitanRarity_Steps(TITAN_SCORE_UP, 1000.0) == TITAN_SCORE_STEPS);
	AssertTrue("one health on a hit", Near(TitanRarity_Steps(TITAN_SCORE_ADD, 1.0), 1.0));
	AssertTrue("nothing added", TitanRarity_Steps(TITAN_SCORE_ADD, -5.0) == 0.0);
	AssertTrue("it has it", TitanRarity_Steps(TITAN_SCORE_ON, 1.0) == 1.0);
	AssertTrue("it has it not", TitanRarity_Steps(TITAN_SCORE_ON, 0.0) == 0.0);
}

void Test_Normal()
{
	char name[16];
	int attrs[2];
	float values[2];
	RarityOf(attrs, values, 0, name, sizeof(name));
	AssertStrEq("no stats", name, "Common");
	// The killstreak look counts nothing.
	attrs[0] = 2025;
	values[0] = 3.0;
	attrs[1] = 2014;
	values[1] = 7.0;
	AssertTrue("only its look", TitanRarity_Score(attrs, values, 2) == 0.0);
}

void Test_Strong()
{
	char name[16];
	// "Giant Volley Soldier's Rocket Launcher": double damage is not all of it.
	int volley[] = { 181, 318, 6, 440, 103, 411 };
	float volleyValues[] = { 2.0, 0.35, 0.1, 8.0, 0.2, 3.0 };
	RarityOf(volley, volleyValues, sizeof(volley), name, sizeof(name));
	AssertStrEq("fires ten times as fast", name, "Legendary");
	// "Ninja Demo's Half-Zatoichi"
	int ninja[] = { 204, 220, 2, 6, 156, 264, 216, 362 };
	float ninjaValues[] = { 1.0, 0.0, 2.0, 0.6, 1.0, 0.66, 520.0, 1.0 };
	RarityOf(ninja, ninjaValues, sizeof(ninja), name, sizeof(name));
	AssertStrEq("double damage, faster", name, "Epic");
	int damage[] = { 2 };
	float damageValues[] = { 2.0 };
	RarityOf(damage, damageValues, 1, name, sizeof(name));
	AssertStrEq("double damage", name, "Rare");
	damageValues[0] = 1.5;
	RarityOf(damage, damageValues, 1, name, sizeof(name));
	AssertStrEq("half more damage", name, "Uncommon");
}

void Test_Weak()
{
	char name[16];
	int weak[] = { 1, 5 };
	float weakValues[] = { 0.5, 2.0 };
	RarityOf(weak, weakValues, sizeof(weak), name, sizeof(name));
	AssertStrEq("half the damage, half as fast", name, "Common");
	AssertTrue("worse than the normal one", TitanRarity_Score(weak, weakValues, sizeof(weak)) < 0.0);
	// "Giant Charged Soldier's Rocket Launcher": reloads fast, fires slowly.
	int charged[] = { 318, 6, 103 };
	float chargedValues[] = { 0.2, 2.0, 0.5 };
	RarityOf(charged, chargedValues, sizeof(charged), name, sizeof(name));
	AssertStrEq("good and bad even out", name, "Common");
	// "Somewhat Smarter Black Box's Rocket Launcher": less than half the damage, no wait between shots.
	int box[] = { 2, 6, 440, 318, 99, 411, 16 };
	float boxValues[] = { 0.45, 0.001, 0.0, 1.6, 1.25, 4.0, 1000.0 };
	RarityOf(box, boxValues, sizeof(box), name, sizeof(name));
	AssertStrEq("weak shots, but no wait", name, "Epic");
}

void Test_OfScore()
{
	AssertEq("less than nothing", TitanRarity_OfScore(-20.0), TitanWeaponRarity_Common);
	AssertEq("just not Uncommon", TitanRarity_OfScore(2.99), TitanWeaponRarity_Common);
	AssertEq("Uncommon", TitanRarity_OfScore(3.0), TitanWeaponRarity_Uncommon);
	AssertEq("Rare", TitanRarity_OfScore(8.0), TitanWeaponRarity_Rare);
	AssertEq("Epic", TitanRarity_OfScore(15.0), TitanWeaponRarity_Epic);
	AssertEq("just not Legendary", TitanRarity_OfScore(29.99), TitanWeaponRarity_Epic);
	AssertEq("Legendary", TitanRarity_OfScore(30.0), TitanWeaponRarity_Legendary);
	AssertEq("never more by its stats", TitanRarity_OfScore(500.0), TitanWeaponRarity_Legendary);
}

void Test_OfWeapon()
{
	int attrs[] = { 1 };
	float values[] = { 0.1 };
	AssertEq("a Legend's, whatever its stats", TitanRarity_OfWeapon(TitanWeaponTier_Base, true, attrs, values, 1), TitanWeaponRarity_Legendary);
	AssertEq("Mythic", TitanRarity_OfWeapon(TitanWeaponTier_Mythic, false, attrs, values, 1), TitanWeaponRarity_Mythic);
	AssertEq("Exotic", TitanRarity_OfWeapon(TitanWeaponTier_Exotic, false, attrs, values, 1), TitanWeaponRarity_Exotic);
	AssertEq("a Mythic one of a Legend", TitanRarity_OfWeapon(TitanWeaponTier_Mythic, true, attrs, values, 1), TitanWeaponRarity_Mythic);
}

void Test_Names()
{
	char name[16];
	TitanWeaponRarity rarity;
	for (int i = 0; i < TITAN_WEAPON_RARITIES; i++)
	{
		TitanRarity_Name(view_as<TitanWeaponRarity>(i), name, sizeof(name));
		AssertTrue(name, TitanRarity_OfName(name, rarity) && rarity == view_as<TitanWeaponRarity>(i));
	}
	rarity = TitanWeaponRarity_Epic;
	AssertFalse("one a weapon never has", TitanRarity_OfName("Titanium", rarity));
	AssertEq("stays as it was", rarity, TitanWeaponRarity_Epic);
	AssertEq("mythic", TitanFound_TierOfName("mythic"), TitanWeaponTier_Mythic);
	AssertEq("exotic", TitanFound_TierOfName("exotic"), TitanWeaponTier_Exotic);
	AssertEq("from before tiers", TitanFound_TierOfName(""), TitanWeaponTier_Base);
}

void Test_Colors()
{
	char text[TITAN_PAINTED_BYTES];
	TitanRarity_Glow(TitanWeaponRarity_Mythic, text, sizeof(text));
	AssertStrEq("the outline", text, "255 215 0 255");
	TitanRarity_Paint(TitanWeaponRarity_Uncommon, "Heavy's Minigun", text, sizeof(text));
	AssertStrEq("the name", text, "\x0700AA4CHeavy's Minigun\x01");
	// The longest title keeps the colour after it.
	char title[96];
	for (int i = 0; i < sizeof(title) - 1; i++)
	{
		title[i] = 'a';
	}
	TitanRarity_Paint(TitanWeaponRarity_Exotic, title, text, sizeof(text));
	AssertEq("a long name", strlen(text), 7 + 95 + 1);
}

/** The head, farm drop or reward the site answers with (#1854). */
void Test_PaintNamed()
{
	char text[TITAN_PAINTED_BYTES];
	TitanRarity_PaintNamed("Epic", "Giant Heavy Robot Head", "\x05", text, sizeof(text));
	AssertStrEq("its rarity", text, "\x07AC00E6Giant Heavy Robot Head\x01");
	TitanRarity_PaintNamed("", "Robot Head", "\x05", text, sizeof(text));
	AssertStrEq("no rarity", text, "\x05Robot Head\x01");
	TitanRarity_PaintNamed("Titanium", "Robot Head", "\x07FFD700", text, sizeof(text));
	AssertStrEq("one not in the table", text, "\x07FFD700Robot Head\x01");
}

/** The site writes the Legend loot line itself: "You got <items> from <legend>." (#1854). */
void Test_PaintIn()
{
	char text[128] = "You got Epic Chest, 500 credits, Epic Chest from Legend I.";
	int at = TitanRarity_PaintIn(text, sizeof(text), 0, "Epic", "Epic Chest", "\x07FFFFFF");
	at = TitanRarity_PaintIn(text, sizeof(text), at, "", "500 credits", "\x07FFFFFF");
	at = TitanRarity_PaintIn(text, sizeof(text), at, "Epic", "Epic Chest", "\x07FFFFFF");
	AssertStrEq("both chests", text,
		"You got \x07AC00E6Epic Chest\x07FFFFFF, 500 credits, \x07AC00E6Epic Chest\x07FFFFFF from Legend I.");
	AssertEq("no third one", TitanRarity_PaintIn(text, sizeof(text), at, "Epic", "Epic Chest", "\x07FFFFFF"), at);
	char full[24] = "You got Epic Chest.";
	AssertEq("no room", TitanRarity_PaintIn(full, sizeof(full), 0, "Epic", "Epic Chest", "\x01"), 0);
	AssertStrEq("the line stays", full, "You got Epic Chest.");
}

/** The name a player sees when they switch to the weapon (#1661). */
void Test_Place()
{
	AssertTrue("in MvM above the health and the ammo", TitanHud_WeaponY(true) == TITAN_HUD_WEAPON_Y);
	AssertTrue("on other maps over the goals at the bottom", TitanHud_WeaponY(false) == TITAN_HUD_WEAPON_GOAL_Y);
	AssertTrue("under the crosshair on both", TITAN_HUD_WEAPON_Y > 0.55 && TITAN_HUD_WEAPON_GOAL_Y > 0.55);
}
