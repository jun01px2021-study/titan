// Tests of the robot weapon drop rules (titan-robotweapons/pure.sp): which
// robots drop, the stats a weapon keeps, durability, wear names and pickup.
#pragma semicolon 1
#pragma newdecls required

#include <sourcemod>

#include "harness.sp"
#include "../titan-robotweapons/pure.sp"
#include <titan/letgo-rules>

public Plugin myinfo =
{
	name = "Titan tests: titan-robotweapons",
	author = "Titan",
	description = "SourceMod tests of titan-robotweapons/pure.sp",
	version = "1.0.0",
	url = "https://titan.tf"
};

public void OnPluginStart()
{
	Tests_Begin("titan-robotweapons");
	Tests_Run("RobotWeapon_SourceOf", Test_SourceOf);
	Tests_Run("RobotWeapon_Chance", Test_Chance);
	Tests_Run("RobotWeapon_ScaleOf", Test_ScaleOf);
	Tests_Run("RobotWeapon_Durability", Test_Durability);
	Tests_Run("RobotWeapon_WearName", Test_WearName);
	Tests_Run("RobotWeapon_WarningCrossed", Test_Warning);
	Tests_Run("RobotWeapon_IsHoldable", Test_IsHoldable);
	Tests_Run("RobotWeapon_CanPick", Test_CanPick);
	Tests_Run("who sees a drop", Test_WhoSees);
	Tests_Run("RobotWeapon_Move", Test_Move);
	Tests_Run("TitanLetGo_IsAway", Test_IsAway);
	Tests_Run("TitanAmmo_AtMost", Test_AmmoAtMost);
	Tests_Run("RobotWeapon_AttrValue", Test_AttrValue);
	Tests_Run("RobotWeapon_Title", Test_Title);
	Tests_End();
}

void Test_SourceOf()
{
	AssertEq("robot", RobotWeapon_SourceOf(true, false, false, "Heavy"), RobotWeaponSource_Robot);
	AssertEq("giant", RobotWeapon_SourceOf(true, true, false, "Giant Heavy"), RobotWeaponSource_Giant);
	AssertEq("human", RobotWeapon_SourceOf(false, false, false, "Player"), RobotWeaponSource_None);
	AssertEq("buster", RobotWeapon_SourceOf(true, false, true, "Sentry Buster"), RobotWeaponSource_None);
	AssertEq("legend", RobotWeapon_SourceOf(true, true, false, "Legend IV · The Larper"), RobotWeaponSource_None);
	AssertEq("legend-like name without the dot", RobotWeapon_SourceOf(true, true, false, "Legendary Soldier"), RobotWeaponSource_Giant);
}

void Test_Chance()
{
	AssertTrue("robot", RobotWeapon_Chance(RobotWeaponSource_Robot, 0.03, 0.25) == 0.03);
	AssertTrue("giant", RobotWeapon_Chance(RobotWeaponSource_Giant, 0.03, 0.25) == 0.25);
	AssertTrue("none", RobotWeapon_Chance(RobotWeaponSource_None, 1.0, 1.0) == 0.0);
	AssertTrue("clamped", RobotWeapon_Chance(RobotWeaponSource_Giant, 0.0, 3.0) == 1.0);
}

void Test_ScaleOf()
{
	AssertTrue("a giant's weapon keeps its size", RobotWeapon_ScaleOf(RobotWeaponSource_Giant, 1.75) == 1.75);
	AssertTrue("a robot's weapon is normal", RobotWeapon_ScaleOf(RobotWeaponSource_Robot, 1.3) == 1.0);
}

void Test_Durability()
{
	AssertTrue("giants last longer", RobotWeapon_MaxDurability(RobotWeaponSource_Giant) > RobotWeapon_MaxDurability(RobotWeaponSource_Robot));
	AssertEq("full", RobotWeapon_Percent(400, 400), 100);
	AssertEq("half", RobotWeapon_Percent(200, 400), 50);
	AssertEq("almost gone shows 1", RobotWeapon_Percent(1, 900), 1);
	AssertEq("gone", RobotWeapon_Percent(0, 400), 0);
	AssertEq("no max", RobotWeapon_Percent(5, 0), 0);
}

void Test_WearName()
{
	char name[16];
	RobotWeapon_WearName(100, name, sizeof(name));
	AssertStrEq("100", name, "Factory New");
	RobotWeapon_WearName(70, name, sizeof(name));
	AssertStrEq("70", name, "Minimal Wear");
	RobotWeapon_WearName(50, name, sizeof(name));
	AssertStrEq("50", name, "Field-Tested");
	RobotWeapon_WearName(30, name, sizeof(name));
	AssertStrEq("30", name, "Well-Worn");
	RobotWeapon_WearName(5, name, sizeof(name));
	AssertStrEq("5", name, "Battle Scarred");
}

void Test_Warning()
{
	AssertEq("low", RobotWeapon_WarningCrossed(26, 25), ROBOTWEAPON_WARN_LOW);
	AssertEq("critical", RobotWeapon_WarningCrossed(11, 10), ROBOTWEAPON_WARN_CRITICAL);
	AssertEq("both at once warns critical", RobotWeapon_WarningCrossed(30, 9), ROBOTWEAPON_WARN_CRITICAL);
	AssertEq("no crossing", RobotWeapon_WarningCrossed(24, 23), 0);
	AssertEq("broken is not a warning", RobotWeapon_WarningCrossed(5, 0), 0);
}

void Test_IsHoldable()
{
	AssertTrue("minigun", RobotWeapon_IsHoldable("tf_weapon_minigun"));
	AssertTrue("saxxy", RobotWeapon_IsHoldable("saxxy"));
	AssertFalse("shield", RobotWeapon_IsHoldable("tf_wearable_demoshield"));
	AssertFalse("builder", RobotWeapon_IsHoldable("tf_weapon_builder"));
	AssertFalse("sapper", RobotWeapon_IsHoldable("tf_weapon_sapper"));
	AssertFalse("watch", RobotWeapon_IsHoldable("tf_weapon_invis"));
	AssertFalse("pda", RobotWeapon_IsHoldable("tf_weapon_pda_engineer_build"));
}

void Test_CanPick()
{
	AssertTrue("RED heavy in reach", RobotWeapon_CanPick(6, 6, 2, true, false, false, 50.0));
	AssertFalse("other class", RobotWeapon_CanPick(3, 6, 2, true, false, false, 50.0));
	AssertFalse("BLU", RobotWeapon_CanPick(6, 6, 3, true, false, false, 50.0));
	AssertFalse("dead", RobotWeapon_CanPick(6, 6, 2, false, false, false, 50.0));
	AssertFalse("bot", RobotWeapon_CanPick(6, 6, 2, true, true, false, 50.0));
	AssertFalse("already holding one", RobotWeapon_CanPick(6, 6, 2, true, false, true, 50.0));
	AssertFalse("too far", RobotWeapon_CanPick(6, 6, 2, true, false, false, 200.0));
}

/** The glow, the marker and the chat line go to who could take the drop from right next to it (#1454). */
void Test_WhoSees()
{
	int classes[] = { 6, 6, 6, 3, 6, 6, 6 };
	int team[] = { 2, 2, 2, 2, 3, 2, 1 };
	bool alive[] = { true, true, false, true, true, true, false };
	bool bot[] = { false, false, false, false, false, true, false };
	bool holding[] = { false, true, false, false, false, false, false };
	int sees = 0;
	for (int i = 0; i < sizeof(classes); i++)
	{
		if (RobotWeapon_CanPick(classes[i], 6, team[i], alive[i], bot[i], holding[i], 0.0))
		{
			sees |= 1 << i;
		}
	}
	AssertEq("only the living RED Heavy who holds none", sees, 1);
}

static int Test_Copies(const RobotWeaponItem a, const RobotWeaponItem b, const RobotWeaponItem c)
{
	return (a.maxDurability > 0 ? 1 : 0) + (b.maxDurability > 0 ? 1 : 0) + (c.maxDurability > 0 ? 1 : 0);
}

/** Drop and pickup (#1468): the same weapon, as worn as it was, and only ever one of it. */
void Test_Move()
{
	RobotWeaponItem hands, ground, other;
	hands.defindex = 202;
	hands.classType = 6;
	hands.scale = 1.75;
	hands.attrCount = 2;
	hands.attrs[1] = 2;
	hands.values[1] = 1.3;
	hands.durability = 123;
	hands.maxDurability = 900;
	strcopy(hands.title, sizeof(RobotWeaponItem::title), "Giant Heavy's Minigun");

	AssertTrue("dropped", RobotWeapon_Move(hands, ground));
	AssertEq("one after the drop", Test_Copies(hands, ground, other), 1);
	AssertFalse("nothing left to drop again", RobotWeapon_Move(hands, other));
	AssertEq("one after a second try", Test_Copies(hands, ground, other), 1);

	AssertTrue("another player takes it", RobotWeapon_Move(ground, other));
	AssertEq("one after the pickup", Test_Copies(hands, ground, other), 1);
	AssertEq("durability", other.durability, 123);
	AssertEq("full durability", other.maxDurability, 900);
	AssertEq("weapon", other.defindex, 202);
	AssertEq("stat count", other.attrCount, 2);
	AssertEq("stat", other.attrs[1], 2);
	AssertTrue("stat value", other.values[1] == 1.3);
	AssertTrue("size", other.scale == 1.75);
	AssertStrEq("title", other.title, "Giant Heavy's Minigun");

	ground.maxDurability = 400;
	ground.durability = 400;
	AssertFalse("never onto one that is there", RobotWeapon_Move(other, ground));
	AssertEq("both stay", Test_Copies(hands, ground, other), 2);
	AssertEq("the one there is untouched", ground.durability, 400);
}

void Test_IsAway()
{
	AssertFalse("right after, on it", TitanLetGo_IsAway(0.1, 10.0, 80.0));
	AssertFalse("later, still on it", TitanLetGo_IsAway(9.0, 40.0, 80.0));
	AssertFalse("at the edge", TitanLetGo_IsAway(9.0, 90.0, 80.0));
	AssertFalse("away at once", TitanLetGo_IsAway(0.5, 300.0, 80.0));
	AssertTrue("stepped away", TitanLetGo_IsAway(1.5, 110.0, 80.0));
}

void Test_AmmoAtMost()
{
	AssertEq("a full clip goes back to what it was", TitanAmmo_AtMost(6, 2), 2);
	AssertEq("never more than the clip holds", TitanAmmo_AtMost(6, 9), 6);
	AssertEq("empty stays empty", TitanAmmo_AtMost(6, 0), 0);
	AssertEq("no clip before: no limit", TitanAmmo_AtMost(6, -1), 6);
	AssertEq("no clip now", TitanAmmo_AtMost(-1, 4), -1);
}

void Test_AttrValue()
{
	AssertTrue("robot base damage", RobotWeapon_AttrValue(2, 0.0, RobotWeaponSource_Robot) == 1.15);
	AssertTrue("giant base damage", RobotWeapon_AttrValue(2, 0.0, RobotWeaponSource_Giant) == 1.3);
	AssertTrue("robot's own better damage", RobotWeapon_AttrValue(2, 1.5, RobotWeaponSource_Robot) == 1.5);
	AssertTrue("damage capped", RobotWeapon_AttrValue(2, 5.0, RobotWeaponSource_Giant) == 2.0);
	AssertTrue("robot fire rate kept", RobotWeapon_AttrValue(6, 0.6, RobotWeaponSource_Robot) == 0.6);
	AssertTrue("fire rate floored", RobotWeapon_AttrValue(6, 0.1, RobotWeaponSource_Giant) == 0.5);
	AssertTrue("slower fire is not kept", RobotWeapon_AttrValue(6, 1.5, RobotWeaponSource_Robot) == 0.0);
	AssertTrue("giant base fire rate", RobotWeapon_AttrValue(6, 1.5, RobotWeaponSource_Giant) == 0.9);
	AssertTrue("unknown attribute", RobotWeapon_AttrValue(1, 0.5, RobotWeaponSource_Giant) == 0.0);
	AssertTrue("penetration flag", RobotWeapon_AttrValue(266, 1.0, RobotWeaponSource_Robot) == 1.0);
	AssertTrue("giant and robot sheens differ", RobotWeapon_Sheen(RobotWeaponSource_Giant) != RobotWeapon_Sheen(RobotWeaponSource_Robot));
	int attrs[ROBOTWEAPON_ATTRS_MAX];
	AssertTrue("known list leaves room for the sheen", RobotWeapon_KnownAttrs(attrs, sizeof(attrs)) + 2 <= ROBOTWEAPON_ATTRS_MAX);
}

void Test_Title()
{
	char kind[32], title[96];
	RobotWeapon_KindName("tf_weapon_minigun", kind, sizeof(kind));
	AssertStrEq("minigun", kind, "Minigun");
	RobotWeapon_KindName("tf_weapon_rocketlauncher_directhit", kind, sizeof(kind));
	AssertStrEq("direct hit", kind, "Direct Hit");
	RobotWeapon_KindName("tf_weapon_unknown_thing", kind, sizeof(kind));
	AssertStrEq("unknown", kind, "Weapon");
	RobotWeapon_Title("Giant Heavy", "Minigun", title, sizeof(title));
	AssertStrEq("possessive", title, "Giant Heavy's Minigun");
	RobotWeapon_Title("Major Bombers", "Grenade Launcher", title, sizeof(title));
	AssertStrEq("ends in s", title, "Major Bombers' Grenade Launcher");
	RobotWeapon_Title("  ", "Bat", title, sizeof(title));
	AssertStrEq("no name", title, "Robot's Bat");
}
