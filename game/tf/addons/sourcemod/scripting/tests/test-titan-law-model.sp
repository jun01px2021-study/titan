// Tests of a rule's target model (include/titan/law/model.inc): "giant robot
// Soldiers" by the model file (titantf/titan#358).
#pragma semicolon 1
#pragma newdecls required

#include <sourcemod>
#include <titan/law/filter>
#include <titan/law/model>

#include "harness.sp"

#define BOSS "models/bots/soldier_boss/bot_soldier_boss.mdl"

public Plugin myinfo =
{
	name = "Titan tests: a rule's target model",
	author = "Titan",
	description = "SourceMod tests of titan/law/model.inc",
	version = "1.0.0",
	url = "https://titan.tf"
};

public void OnPluginStart()
{
	Tests_Begin("titan-law-model");
	Tests_Run("part of the path", Test_Contains);
	Tests_Run("the whole path", Test_Exact);
	Tests_End();
}

void Test_Contains()
{
	AssertTrue("the giant Soldier", Law_ModelRuleMatches(BOSS, "bot_soldier_boss", 1));
	AssertTrue("any case", Law_ModelRuleMatches(BOSS, "Bot_Soldier_Boss", 1));
	AssertFalse("the case matters", Law_ModelRuleMatches(BOSS, "Bot_Soldier_Boss", 3));
	AssertFalse("the small Soldier", Law_ModelRuleMatches("models/bots/soldier/bot_soldier.mdl", "bot_soldier_boss", 1));
}

void Test_Exact()
{
	AssertTrue("the whole path", Law_ModelRuleMatches(BOSS, BOSS, 0));
	AssertFalse("a part of it", Law_ModelRuleMatches(BOSS, "bot_soldier_boss", 0));
}
