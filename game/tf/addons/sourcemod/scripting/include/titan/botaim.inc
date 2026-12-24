// Where a TF2 bot (tf_bot) that titan/botwalk walks looks, whom it sees and how near it fights (titantf/titan#1960).
// Its own bot brain keeps shooting. Used by the neutral robots (titan-legends) and the bots in team contracts
// (titan-missions).
#if defined _titan_botaim_included
 #endinput
#endif
#define _titan_botaim_included

#include <sdktools>
#include <tf2_stocks>
#include <titan/common/turn>

/** Nothing of the map stands between their eyes, `range` units at most. */
stock bool BotAim_Sees(int client, int other, float range)
{
	float eyes[3], at[3];
	GetClientEyePosition(client, eyes);
	GetClientEyePosition(other, at);
	if (GetVectorDistance(eyes, at) > range)
	{
		return false;
	}
	TR_TraceRayFilter(eyes, at, MASK_VISIBLE, RayType_EndPoint, BotAim_TraceWorld);
	return !TR_DidHit();
}

public bool BotAim_TraceWorld(int entity, int contentsMask)
{
	return entity == 0 || entity > MaxClients;
}

/** How near the bot goes to an enemy in sight. */
stock float BotAim_Range(int client)
{
	int melee = GetPlayerWeaponSlot(client, 2);
	if (melee > MaxClients && GetEntPropEnt(client, Prop_Send, "m_hActiveWeapon") == melee)
	{
		return 40.0;
	}
	switch (TF2_GetPlayerClass(client))
	{
		case TFClass_Pyro, TFClass_Spy: return 120.0;
		case TFClass_Scout: return 200.0;
		case TFClass_Engineer: return 300.0;
		case TFClass_Medic: return 350.0;
		case TFClass_Sniper: return 2500.0;
	}
	return 500.0;
}

/** Turns the view: to `target`, an enemy in sight, or with 0 where it steps. While it shoots, its brain has the view. */
stock void BotAim_Face(int client, int target, const float step[3], int buttons, float angles[3])
{
	if ((buttons & IN_ATTACK) != 0)
	{
		return;
	}
	float eyes[3], at[3], want[3];
	GetClientEyePosition(client, eyes);
	if (target != 0)
	{
		GetClientEyePosition(target, at);
	}
	else
	{
		at = step;
		at[2] = eyes[2];
	}
	MakeVectorFromPoints(eyes, at, at);
	GetVectorAngles(at, want);
	if (target == 0 || FloatAbs(Titan_AngleDiff(want[1], angles[1])) > 35.0)
	{
		Titan_TurnTo(angles, want, 9.0);
	}
}
