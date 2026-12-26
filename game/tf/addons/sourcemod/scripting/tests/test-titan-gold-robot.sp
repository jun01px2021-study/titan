// Tests of the gold robot models (include/titan/gold-robot.inc, #1711): which of TF2's robot models has
// a gold one, and the way back. Run by `bun run game:test:sm`.
#pragma semicolon 1
#pragma newdecls required

#include <sourcemod>

#include "harness.sp"
#include <titan/gold-robot>

public Plugin myinfo =
{
	name = "Titan tests: titan gold robot",
	author = "Titan",
	description = "SourceMod tests of include/titan/gold-robot.inc",
	version = "1.0.0",
	url = "https://titan.tf"
};

public void OnPluginStart()
{
	Tests_Begin("titan-gold-robot");
	Tests_Run("Titan_GoldRobotFor", Test_For);
	Tests_Run("Titan_GoldRobotFor without a gold model", Test_None);
	Tests_Run("Titan_StockRobotOf", Test_Back);
	Tests_Run("Titan_StockRobotOf other models", Test_Other);
	Tests_Run("Titan_GoldZombieModel, every class", Test_Zombie);
	Tests_Run("which robot is a zombie", Test_IsZombie);
	Tests_Run("Titan_StockZombieOf other models", Test_ZombieOther);
	Tests_End();
}

void Test_For()
{
	char gold[PLATFORM_MAX_PATH];
	int heavy = Titan_GoldRobotFor("models/bots/heavy/bot_heavy.mdl");
	AssertTrue("heavy", heavy >= 0);
	AssertEq("a giant wears the same", Titan_GoldRobotFor("models/bots/heavy_boss/bot_heavy_boss.mdl"), heavy);
	AssertEq("any case", Titan_GoldRobotFor("models/bots/Heavy/bot_heavy.mdl"), heavy);
	Titan_GoldRobotModel(heavy, gold, sizeof(gold));
	AssertStrEq("its path", gold, "models/titan/goldbots2/bot_heavy.mdl");
}

void Test_None()
{
	AssertEq("spy keeps the tint", Titan_GoldRobotFor("models/bots/spy/bot_spy.mdl"), -1);
	AssertEq("sentry buster", Titan_GoldRobotFor("models/bots/demo/bot_sentry_buster.mdl"), -1);
	AssertEq("a player", Titan_GoldRobotFor("models/player/heavy.mdl"), -1);
	AssertEq("no model", Titan_GoldRobotFor(""), -1);
}

void Test_Back()
{
	char model[PLATFORM_MAX_PATH], name[16], stock_[PLATFORM_MAX_PATH];
	for (int index = 0; index < TITAN_GOLD_ROBOTS; index++)
	{
		Titan_GoldRobotName(index, name, sizeof(name));
		Titan_GoldRobotModel(index, model, sizeof(model));
		FormatEx(stock_, sizeof(stock_), "models/bots/%s/bot_%s.mdl", name, name);
		AssertTrue(name, Titan_StockRobotOf(model, sizeof(model), false));
		AssertStrEq(name, model, stock_);
		AssertEq(name, Titan_GoldRobotFor(model), index);
	}
	strcopy(model, sizeof(model), "models/titan/goldbots2/bot_demo.mdl");
	Titan_StockRobotOf(model, sizeof(model), true);
	AssertStrEq("giant", model, "models/bots/demo_boss/bot_demo_boss.mdl");
	strcopy(model, sizeof(model), "models/titan/goldbots2/bot_sniper.mdl");
	Titan_StockRobotOf(model, sizeof(model), true);
	AssertStrEq("TF2 has no giant sniper model", model, "models/bots/sniper/bot_sniper.mdl");
}

void Test_Other()
{
	char model[PLATFORM_MAX_PATH];
	strcopy(model, sizeof(model), "models/bots/heavy/bot_heavy.mdl");
	AssertFalse("a stock robot", Titan_StockRobotOf(model, sizeof(model), true));
	AssertStrEq("stays", model, "models/bots/heavy/bot_heavy.mdl");
	strcopy(model, sizeof(model), "models/titan/statue/heavy.mdl");
	AssertFalse("the Golden and Ice skin's body", Titan_StockRobotOf(model, sizeof(model), false));
	AssertStrEq("stays too", model, "models/titan/statue/heavy.mdl");
}

/** A Halloween mission's robot, normal or giant (a giant is the same model, only bigger): its gold body and the way back. */
void Test_Zombie()
{
	static const char files[][] = { "", "scout", "sniper", "soldier", "demo", "medic", "heavy", "pyro", "spy", "engineer" };
	char model[PLATFORM_MAX_PATH], want[PLATFORM_MAX_PATH];
	for (int class = 1; class < sizeof(files); class++)
	{
		AssertTrue(files[class], Titan_GoldZombieModel(class, model, sizeof(model)));
		FormatEx(want, sizeof(want), "models/titan/statue/%s.mdl", files[class]);
		AssertStrEq(files[class], model, want);
		AssertTrue(files[class], Titan_StockZombieOf(model, sizeof(model)));
		FormatEx(want, sizeof(want), "models/player/%s.mdl", files[class]);
		AssertStrEq(files[class], model, want);
	}
	AssertFalse("no class", Titan_GoldZombieModel(0, model, sizeof(model)));
	AssertFalse("past the last class", Titan_GoldZombieModel(sizeof(files), model, sizeof(model)));
}

void Test_IsZombie()
{
	AssertTrue("a zombie has no custom model", Titan_IsPlayerModel(""));
	AssertTrue("or the player's own", Titan_IsPlayerModel("models/player/Heavy.mdl"));
	AssertFalse("a robot", Titan_IsPlayerModel("models/bots/heavy/bot_heavy.mdl"));
	AssertFalse("a giant robot", Titan_IsPlayerModel("models/bots/heavy_boss/bot_heavy_boss.mdl"));
	AssertFalse("a mission's own model", Titan_IsPlayerModel("models/bots/skeleton_sniper/skeleton_sniper.mdl"));
	AssertTrue("Zombie Scout", Titan_IsSoul(5617));
	AssertTrue("Zombie Sniper", Titan_IsSoul(5625));
	AssertFalse("the item before", Titan_IsSoul(5616));
	AssertFalse("Pile Of Curses", Titan_IsSoul(5626));
}

void Test_ZombieOther()
{
	char model[PLATFORM_MAX_PATH];
	strcopy(model, sizeof(model), "models/titan/goldbots2/bot_heavy.mdl");
	AssertFalse("a gold robot", Titan_StockZombieOf(model, sizeof(model)));
	AssertStrEq("stays", model, "models/titan/goldbots2/bot_heavy.mdl");
	strcopy(model, sizeof(model), "models/titan/silver/heavy.mdl");
	AssertFalse("the Silver skin", Titan_StockZombieOf(model, sizeof(model)));
	model[0] = '\0';
	AssertFalse("no model", Titan_StockZombieOf(model, sizeof(model)));
	AssertStrEq("stays none", model, "");
}
