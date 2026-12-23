// Tests of the rule which death look a robot can have (include/titan/common/
// ragdoll.inc, #1654): what is no good on a robot leaves its normal death.
// Run by `bun run game:test:sm`.
#pragma semicolon 1
#pragma newdecls required

#include <sourcemod>

#include "harness.sp"
#include <titan/common/ragdoll>

public Plugin myinfo =
{
	name = "Titan tests: titan ragdoll",
	author = "Titan",
	description = "SourceMod tests of include/titan/common/ragdoll.inc",
	version = "1.0.0",
	url = "https://titan.tf"
};

public void OnPluginStart()
{
	Tests_Begin("titan-ragdoll");
	Tests_Run("Titan_RagdollFits small robot", Test_Small);
	Tests_Run("Titan_RagdollFits giant", Test_Giant);
	Tests_Run("Titan_RagdollFits no pieces (Engineer robot, Sentry Buster)", Test_NoPieces);
	Tests_Run("Titan_RagdollFits no joints", Test_NoJoints);
	Tests_End();
}

void Test_Small()
{
	for (TitanRagdoll look = TitanRagdoll_Gold; look <= TitanRagdoll_Launch; look++)
	{
		AssertTrue("every look", Titan_RagdollFits(look, false, 17, true, true));
	}
}

void Test_Giant()
{
	for (TitanRagdoll look = TitanRagdoll_Gold; look <= TitanRagdoll_Launch; look++)
	{
		bool dissolves = look == TitanRagdoll_Dissolve || look == TitanRagdoll_Shatter;
		AssertTrue("all but the two that dissolve", Titan_RagdollFits(look, true, 17, true, true) != dissolves);
	}
}

void Test_NoPieces()
{
	AssertFalse("gibs", Titan_RagdollFits(TitanRagdoll_Gibs, false, 18, false, false));
	AssertFalse("shatter", Titan_RagdollFits(TitanRagdoll_Shatter, false, 18, false, false));
	AssertFalse("no head to throw", Titan_RagdollFits(TitanRagdoll_Decapitated, false, 18, false, false));
	AssertTrue("gold", Titan_RagdollFits(TitanRagdoll_Gold, false, 18, false, false));
	AssertTrue("dissolve", Titan_RagdollFits(TitanRagdoll_Dissolve, false, 18, false, false));
}

void Test_NoJoints()
{
	AssertFalse("no physics file", Titan_RagdollFits(TitanRagdoll_Gold, false, 0, false, false));
	AssertFalse("one stiff part", Titan_RagdollFits(TitanRagdoll_Ice, false, 1, true, false));
	AssertTrue("one part, with pieces", Titan_RagdollFits(TitanRagdoll_Gibs, false, 1, true, false));
}
