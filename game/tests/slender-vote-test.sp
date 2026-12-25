// Test plugin of slender-vote.sh (titantf/titan#1992): logs when Slender Fortress starts its boss pack vote.
#pragma semicolon 1
#pragma newdecls required
#include <sourcemod>

public Plugin myinfo = { name = "Slender vote test" };

public void OnConfigsExecuted()
{
	ConVar minutes = FindConVar("sf2_boss_profile_pack_endvote_start");
	LogMessage("Slender vote test: ready, vote at %d minute(s) left", minutes == null ? -1 : minutes.IntValue);
}

public void SF2_OnBossPackVoteStart()
{
	int left;
	GetMapTimeLeft(left);
	LogMessage("Slender vote test: vote started with %d seconds left", left);
}
