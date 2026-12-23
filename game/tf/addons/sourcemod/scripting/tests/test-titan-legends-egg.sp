// Tests of the Legend Eggs' pure rules (titan-legends/egg-pure.sp, #1075): what
// a legend reports by origin, the egg slots, the cooldown and the order of the
// refusals. Run by `bun run game:test:sm`.
#pragma semicolon 1
#pragma newdecls required

#include <sourcemod>

#include "harness.sp"
// Optional: the test plugin must load without titan-legends.
#undef REQUIRE_PLUGIN
#include <titan/legends>
#define REQUIRE_PLUGIN
#include "../titan-legends/egg-pure.sp"

public Plugin myinfo =
{
	name = "Titan tests: titan-legends egg",
	author = "Titan",
	description = "SourceMod tests of titan-legends/egg-pure.sp",
	version = "1.0.0",
	url = "https://titan.tf"
};

public void OnPluginStart()
{
	Tests_Begin("titan-legends-egg");
	Tests_Run("Legends_OriginReports", Test_OriginReports);
	Tests_Run("Legends_OriginCountsContract", Test_OriginCountsContract);
	Tests_Run("Legends_RematchDue", Test_RematchDue);
	Tests_Run("Legends_MarkedOrigin", Test_MarkedOrigin);
	Tests_Run("Legends_EggSlotValid", Test_EggSlotValid);
	Tests_Run("Legends_EggCooldownLeft", Test_EggCooldownLeft);
	Tests_Run("Legends_EggRefusal", Test_EggRefusal);
	Tests_Run("Legends_EggMapBlocked", Test_EggMapBlocked);
	Tests_Run("Legends_EggModeAllowed", Test_EggModeAllowed);
	Tests_Run("Legends_EggResultName", Test_EggResultName);
	Tests_End();
}

void Test_OriginReports()
{
	AssertTrue("pool legend hits the pool", Legends_OriginReportsPool(LEGENDS_ORIGIN_POOL));
	AssertFalse("test legend does not", Legends_OriginReportsPool(LEGENDS_ORIGIN_TEST));
	AssertFalse("egg legend does not", Legends_OriginReportsPool(LEGENDS_ORIGIN_EGG));
	AssertTrue("pool legend drops loot", Legends_OriginReportsLoot(LEGENDS_ORIGIN_POOL));
	AssertFalse("test legend drops none", Legends_OriginReportsLoot(LEGENDS_ORIGIN_TEST));
	AssertTrue("egg legend drops loot", Legends_OriginReportsLoot(LEGENDS_ORIGIN_EGG));
	AssertTrue("staff's legend hits the pool", Legends_OriginReportsPool(LEGENDS_ORIGIN_STAFF));
	AssertFalse("a rematch never does", Legends_OriginReportsPool(LEGENDS_ORIGIN_REMATCH));
	AssertFalse("a rematch drops none", Legends_OriginReportsLoot(LEGENDS_ORIGIN_REMATCH));
	AssertTrue("a rematch is the wave's legend", Legends_OriginIsWave(LEGENDS_ORIGIN_REMATCH));
	AssertFalse("an egg legend is not", Legends_OriginIsWave(LEGENDS_ORIGIN_EGG));
}

/** The contract of a Legend (#1715): every real fight counts, a spawn of staff never does. */
void Test_OriginCountsContract()
{
	AssertTrue("pool legend", Legends_OriginCountsContract(LEGENDS_ORIGIN_POOL));
	AssertTrue("egg legend", Legends_OriginCountsContract(LEGENDS_ORIGIN_EGG));
	AssertTrue("rematch", Legends_OriginCountsContract(LEGENDS_ORIGIN_REMATCH));
	AssertFalse("spawned by staff", Legends_OriginCountsContract(LEGENDS_ORIGIN_STAFF));
	AssertFalse("test spawn", Legends_OriginCountsContract(LEGENDS_ORIGIN_TEST));
}

void Test_RematchDue()
{
	AssertFalse("none beaten yet", Legends_RematchDue(true, 0, 0, 25));
	AssertFalse("nothing at all", Legends_RematchDue(false, 0, 0, 25));
	AssertTrue("a low roll", Legends_RematchDue(true, 2, 24, 25));
	AssertFalse("a high roll", Legends_RematchDue(true, 2, 25, 25));
	AssertTrue("every spawn once all are beaten", Legends_RematchDue(false, 7, 99, 25));
}

void Test_MarkedOrigin()
{
	AssertEq("no legend: pool", Legends_MarkedOrigin(0, 0, LEGENDS_ORIGIN_POOL), LEGENDS_ORIGIN_POOL);
	// One bot (userid 7) hatched from an egg, then promoted again by a wave.
	int mark = Legends_MarkUserId(7, LEGENDS_ORIGIN_EGG);
	AssertEq("egg marks its bot", mark, 7);
	AssertEq("egg legend is an egg", Legends_MarkedOrigin(7, mark, LEGENDS_ORIGIN_EGG), LEGENDS_ORIGIN_EGG);
	AssertEq("another legend is not", Legends_MarkedOrigin(8, mark, LEGENDS_ORIGIN_EGG), LEGENDS_ORIGIN_POOL);
	mark = Legends_MarkUserId(7, LEGENDS_ORIGIN_POOL);
	AssertEq("wave promote clears the mark", mark, 0);
	AssertEq("same bot as a wave legend is a pool legend", Legends_MarkedOrigin(7, mark, LEGENDS_ORIGIN_POOL), LEGENDS_ORIGIN_POOL);
	// A test legend, then the legend goes (Spawn_Clear: 0, pool) and the bot comes back as a wave legend.
	mark = Legends_MarkUserId(7, LEGENDS_ORIGIN_TEST);
	AssertEq("test legend is a test one", Legends_MarkedOrigin(7, mark, LEGENDS_ORIGIN_TEST), LEGENDS_ORIGIN_TEST);
	mark = Legends_MarkUserId(0, LEGENDS_ORIGIN_POOL);
	AssertEq("cleared mark", mark, 0);
	AssertEq("same bot after the clear is a pool legend", Legends_MarkedOrigin(7, mark, LEGENDS_ORIGIN_POOL), LEGENDS_ORIGIN_POOL);
}

void Test_EggSlotValid()
{
	AssertFalse("slot 0", Legends_EggSlotValid(0));
	AssertTrue("slot 1", Legends_EggSlotValid(1));
	AssertTrue("slot 7", Legends_EggSlotValid(7));
	AssertFalse("slot 8", Legends_EggSlotValid(8));
	AssertFalse("slot -1", Legends_EggSlotValid(-1));
}

void Test_EggCooldownLeft()
{
	AssertEq("no hatch yet", Legends_EggCooldownLeft(100.0, -1.0, 600.0), 0);
	AssertEq("cooldown off", Legends_EggCooldownLeft(100.0, 90.0, 0.0), 0);
	AssertEq("just hatched", Legends_EggCooldownLeft(100.0, 100.0, 600.0), 600);
	AssertEq("rounds up", Legends_EggCooldownLeft(100.5, 100.0, 600.0), 600);
	AssertEq("one second left", Legends_EggCooldownLeft(699.2, 100.0, 600.0), 1);
	AssertEq("over", Legends_EggCooldownLeft(700.0, 100.0, 600.0), 0);
	AssertEq("long over", Legends_EggCooldownLeft(5000.0, 100.0, 600.0), 0);
}

static void Gate_Open(LegendEggGate gate)
{
	gate.enabled = true;
	gate.wrongMode = false;
	gate.storyMap = false;
	gate.ready = true;
	gate.capReached = false;
	gate.cooldownLeft = 0;
	gate.legendFound = true;
	gate.robotServer = false;
	gate.hasRobot = false;
	gate.hasPlace = true;
}

void Test_EggRefusal()
{
	LegendEggGate gate;
	Gate_Open(gate);
	AssertEq("all open: ok", Legends_EggRefusal(gate), TitanLegendsEgg_Ok);

	gate.robotServer = true;
	AssertEq("robot server without a wave", Legends_EggRefusal(gate), TitanLegendsEgg_NoWave);
	gate.hasRobot = true;
	AssertEq("robot server in a wave", Legends_EggRefusal(gate), TitanLegendsEgg_Ok);

	gate.hasPlace = false;
	AssertEq("no room", Legends_EggRefusal(gate), TitanLegendsEgg_BadPlace);
	gate.hasRobot = false;
	AssertEq("the wave before the place", Legends_EggRefusal(gate), TitanLegendsEgg_NoWave);
	gate.legendFound = false;
	AssertEq("the legend before the wave", Legends_EggRefusal(gate), TitanLegendsEgg_UnknownLegend);
	gate.cooldownLeft = 42;
	AssertEq("the cooldown before the legend", Legends_EggRefusal(gate), TitanLegendsEgg_Cooldown);
	gate.capReached = true;
	AssertEq("the cap before the cooldown", Legends_EggRefusal(gate), TitanLegendsEgg_AlreadyAlive);
	gate.ready = false;
	AssertEq("not loaded before the cap", Legends_EggRefusal(gate), TitanLegendsEgg_NotLoaded);
	gate.wrongMode = true;
	AssertEq("the mode before not loaded", Legends_EggRefusal(gate), TitanLegendsEgg_WrongMode);
	gate.storyMap = true;
	AssertEq("the story map before the mode (#1155)", Legends_EggRefusal(gate), TitanLegendsEgg_StoryMap);
	gate.enabled = false;
	AssertEq("eggs off first", Legends_EggRefusal(gate), TitanLegendsEgg_ModeOff);

	Gate_Open(gate);
	gate.wrongMode = true;
	AssertEq("wrong mode alone (#1125)", Legends_EggRefusal(gate), TitanLegendsEgg_WrongMode);

	// #1155: a Machine Attacks map refuses the egg on the robot server, in a wave, with room.
	Gate_Open(gate);
	gate.robotServer = true;
	gate.hasRobot = true;
	gate.storyMap = true;
	AssertEq("story map in a wave (#1155)", Legends_EggRefusal(gate), TitanLegendsEgg_StoryMap);

	Gate_Open(gate);
	gate.capReached = true;
	AssertEq("cap reached alone", Legends_EggRefusal(gate), TitanLegendsEgg_AlreadyAlive);
	Gate_Open(gate);
	gate.cooldownLeft = 1;
	AssertEq("cooldown alone", Legends_EggRefusal(gate), TitanLegendsEgg_Cooldown);
}

void Test_EggMapBlocked()
{
	char list[] = LEGENDS_EGG_BLOCKED_MAPS;
	AssertTrue("Gun Game", Legends_EggMapBlocked("gg_deadlock_v18", list));
	AssertTrue("Gun Game, any case", Legends_EggMapBlocked("GG_Fortress", list));
	AssertTrue("Deathrun", Legends_EggMapBlocked("dr_spongebob", list));
	AssertTrue("Freak Fortress", Legends_EggMapBlocked("ff2_dustbowl", list));
	AssertTrue("VSH", Legends_EggMapBlocked("vsh_maul", list));
	AssertTrue("TF2Ware", Legends_EggMapBlocked("tf2ware_ultimate_fix", list));
	AssertTrue("WarioWare", Legends_EggMapBlocked("warioware_redux_v6rc", list));
	AssertTrue("minigames", Legends_EggMapBlocked("mg_minigames_v3", list));
	AssertFalse("x1000 payload", Legends_EggMapBlocked("pl_upward", list));
	AssertFalse("Class Wars arena", Legends_EggMapBlocked("arena_lumberyard", list));
	AssertFalse("Randomizer koth", Legends_EggMapBlocked("koth_harvest_final", list));
	AssertFalse("ctf_2fort", Legends_EggMapBlocked("ctf_2fort", list));
	AssertFalse("empty list", Legends_EggMapBlocked("gg_deadlock", ""));
	AssertFalse("prefix in the middle", Legends_EggMapBlocked("cp_gg_test", list));
}

void Test_EggModeAllowed()
{
	char allowed[] = "x1000 class-wars randomizer halloween winter";
	AssertTrue("x1000", Legends_EggModeAllowed(true, "x1000", allowed));
	AssertTrue("any case", Legends_EggModeAllowed(true, "Class-Wars", allowed));
	AssertFalse("Gun Game", Legends_EggModeAllowed(true, "gungame", allowed));
	AssertFalse("Deathrun", Legends_EggModeAllowed(true, "deathrun", allowed));
	AssertFalse("Freak Fortress", Legends_EggModeAllowed(true, "freakfortress", allowed));
	AssertFalse("TF2Ware", Legends_EggModeAllowed(true, "tf2ware", allowed));
	AssertFalse("minigames", Legends_EggModeAllowed(true, "minigames", allowed));
	AssertFalse("no mode detected yet: closed", Legends_EggModeAllowed(true, "", allowed));
	AssertFalse("no titan-modes: closed", Legends_EggModeAllowed(false, "x1000", allowed));
	AssertFalse("empty list", Legends_EggModeAllowed(true, "x1000", ""));
}

void Test_EggResultName()
{
	char name[24];
	Legends_EggResultName(TitanLegendsEgg_Ok, name, sizeof(name));
	AssertStrEq("ok", name, "ok");
	Legends_EggResultName(TitanLegendsEgg_AlreadyAlive, name, sizeof(name));
	AssertStrEq("already alive", name, "already_alive");
	Legends_EggResultName(TitanLegendsEgg_Cooldown, name, sizeof(name));
	AssertStrEq("cooldown", name, "cooldown");
	Legends_EggResultName(TitanLegendsEgg_BadPlace, name, sizeof(name));
	AssertStrEq("bad place", name, "bad_place");
	Legends_EggResultName(TitanLegendsEgg_NotLoaded, name, sizeof(name));
	AssertStrEq("not loaded", name, "not_loaded");
	Legends_EggResultName(TitanLegendsEgg_UnknownLegend, name, sizeof(name));
	AssertStrEq("unknown legend", name, "unknown_legend");
	Legends_EggResultName(TitanLegendsEgg_ModeOff, name, sizeof(name));
	AssertStrEq("mode off", name, "mode_off");
	Legends_EggResultName(TitanLegendsEgg_NoWave, name, sizeof(name));
	AssertStrEq("no wave", name, "no_wave");
	Legends_EggResultName(TitanLegendsEgg_WrongMode, name, sizeof(name));
	AssertStrEq("wrong mode", name, "wrong_mode");
	Legends_EggResultName(TitanLegendsEgg_StoryMap, name, sizeof(name));
	AssertStrEq("story map", name, "story_map");
}
