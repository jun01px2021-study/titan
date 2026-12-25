// Tests of titan-server/netlimits.sp on a living bot (#1580). tests/test-titan-server.sp
// checks only its sums: a property that TF2 does not have shows only on a real
// player, and then as an error on every command of every player.
#pragma semicolon 1
#pragma newdecls required

#include <sourcemod>
#include <sdktools>
#include <sdkhooks>
#include <tf2>
#include <tf2_stocks>

#include "harness.sp"
#include "../titan-server/pure.sp"
#include "../titan-server/netlimits.sp"

public Plugin myinfo =
{
	name = "Titan tests: titan-server on a bot",
	author = "Titan",
	description = "SourceMod tests of titan-server/netlimits.sp",
	version = "1.0.0",
	url = "https://titan.tf"
};

static int s_iBot;

public void OnPluginStart()
{
	Tests_Begin("titan-server-net");
	Tests_Run("a living bot with a weapon", Test_Bot);
	Tests_Run("NetLimits_OnPlayerRunCmd holds and frees the Medic's ammo", Test_MedicAmmoHold);
	Tests_Run("NetLimits_OnPostThinkPost turns 359 degrees into -1", Test_Pitch);
	Tests_Run("NetLimits_OnGiantTransmit and RestoreEyes", Test_GiantEyes);
	Tests_End();
	if (s_iBot > 0 && IsClientInGame(s_iBot))
	{
		KickClient(s_iBot);
	}
}

void Test_Bot()
{
	s_iBot = CreateFakeClient("Net limits");
	AssertTrue("a bot joins", s_iBot > 0 && IsClientInGame(s_iBot));
	ChangeClientTeam(s_iBot, view_as<int>(TFTeam_Red));
	TF2_SetPlayerClass(s_iBot, TFClass_Scout);
	TF2_RespawnPlayer(s_iBot);
	AssertTrue("it lives", IsPlayerAlive(s_iBot));
	AssertTrue("it holds a weapon", GetEntPropEnt(s_iBot, Prop_Send, "m_hActiveWeapon") != -1);
}

/** As if TF2 just capped the ammo: 500 sent, 500 remembered, next send in 0.2 s. */
void Test_MedicAmmoHold()
{
	int sent = FindSendPropInfo("CTFPlayer", "m_nActiveWpnClip");
	int tick = FindSendPropInfo("CTFPlayer", "m_nTickBase");
	AssertTrue("TF2 has the ammo field", sent > 0);
	AssertTrue("TF2 has the player's clock", tick > 0);
	int weapon = GetEntPropEnt(s_iBot, Prop_Send, "m_hActiveWeapon");
	float now = GetEntData(s_iBot, tick) * GetTickInterval();

	NetLimits_OnPlayerRunCmd(s_iBot);
	SetEntProp(weapon, Prop_Data, "m_iClip1", 5000);
	SetEntData(s_iBot, sent, NETLIMIT_AMMO, 2);
	SetEntData(s_iBot, sent + 2, NETLIMIT_AMMO, 2);
	SetEntDataFloat(s_iBot, sent + 4, now + 0.2);
	NetLimits_OnPlayerRunCmd(s_iBot);   // sees the cap
	NetLimits_OnPlayerRunCmd(s_iBot);   // holds it
	AssertTrue("the next send is held back", GetEntDataFloat(s_iBot, sent + 4) > now + 0.4);

	SetEntProp(weapon, Prop_Data, "m_iClip1", 6);
	NetLimits_OnPlayerRunCmd(s_iBot);
	AssertTrue("6 is sent at once", GetEntDataFloat(s_iBot, sent + 4) <= now + 0.01);
}

void Test_Pitch()
{
	SetEntPropFloat(s_iBot, Prop_Send, "m_angEyeAngles[0]", 359.0);
	NetLimits_OnPostThinkPost(s_iBot);
	AssertTrue("-1", GetEntPropFloat(s_iBot, Prop_Send, "m_angEyeAngles[0]") == -1.0);
}

void Test_GiantEyes()
{
	SetEntPropFloat(s_iBot, Prop_Send, "m_vecViewOffset[2]", 300.0);
	NetLimits_OnGiantTransmit(s_iBot, s_iBot);
	AssertTrue("256 is sent", GetEntPropFloat(s_iBot, Prop_Send, "m_vecViewOffset[2]") == NETLIMIT_EYE_HEIGHT);
	NetLimits_RestoreEyes();
	AssertTrue("the real height is back", GetEntPropFloat(s_iBot, Prop_Send, "m_vecViewOffset[2]") == 300.0);
}
