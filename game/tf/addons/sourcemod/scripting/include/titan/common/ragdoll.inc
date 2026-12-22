// Gold statue ragdolls (the Saxxy / Golden Frying Pan death look): the engine
// draws gold only on a `tf_ragdoll` made with m_bGoldRagdoll set, so a death
// ragdoll is swapped for a gold copy the frame after it was made. Used by the
// Midas Touch cheat (titan-cheats) and the Golden skin (titan-cosmetics,
// #1346).
#if defined _titan_common_ragdoll_included
 #endinput
#endif
#define _titan_common_ragdoll_included

#include <sdktools>
#include <titan/common/entity>

/** Copy what the client needs to draw the same ragdoll (position, force, pose flags, scales). */
static stock void Titan_CopyRagdoll(int from, int to)
{
	static const char vectors[][] = { "m_vecRagdollOrigin", "m_vecRagdollVelocity", "m_vecForce" };
	static const char ints[][] = { "m_iPlayerIndex", "m_nForceBone", "m_bBurning", "m_bElectrocuted", "m_bFeignDeath",
		"m_bWasDisguised", "m_bOnGround", "m_bCloaked", "m_iDamageCustom", "m_iTeam", "m_iClass" };
	static const char floats[][] = { "m_flHeadScale", "m_flTorsoScale", "m_flHandScale" };
	float vec[3];
	for (int i = 0; i < sizeof(vectors); i++)
	{
		if (HasEntProp(from, Prop_Send, vectors[i]))
		{
			GetEntPropVector(from, Prop_Send, vectors[i], vec);
			SetEntPropVector(to, Prop_Send, vectors[i], vec);
		}
	}
	for (int i = 0; i < sizeof(ints); i++)
	{
		if (HasEntProp(from, Prop_Send, ints[i]))
		{
			SetEntProp(to, Prop_Send, ints[i], GetEntProp(from, Prop_Send, ints[i]));
		}
	}
	for (int i = 0; i < sizeof(floats); i++)
	{
		if (HasEntProp(from, Prop_Send, floats[i]))
		{
			SetEntPropFloat(to, Prop_Send, floats[i], GetEntPropFloat(from, Prop_Send, floats[i]));
		}
	}
	// The dead player, whose model the client draws: a handle in today's TF2 (m_iPlayerIndex
	// above is the old name and no longer exists, #50).
	if (HasEntProp(from, Prop_Send, "m_hPlayer"))
	{
		SetEntPropEnt(to, Prop_Send, "m_hPlayer", GetEntPropEnt(from, Prop_Send, "m_hPlayer"));
	}
	// A tf_ragdoll sends its place as m_vecRagdollOrigin only: reading "m_vecOrigin" from it
	// throws, which left every statue unmade (#1346).
	if (HasEntProp(from, Prop_Send, "m_vecRagdollOrigin"))
	{
		GetEntPropVector(from, Prop_Send, "m_vecRagdollOrigin", vec);
		TeleportEntity(to, vec, NULL_VECTOR, NULL_VECTOR);
	}
}

/**
 * Turn `victim`'s death ragdoll into a gold statue. Call it the frame after
 * player_death: the engine makes the ragdoll after the event. False when there
 * is no ragdoll to turn (gibbed, turned to ash, already gold, no edict room).
 */
stock bool Titan_GoldRagdoll(int victim)
{
	int old = GetEntPropEnt(victim, Prop_Send, "m_hRagdoll");
	if (!Titan_IsValidEnt(old))
	{
		return false;
	}
	char classname[32];
	GetEntityClassname(old, classname, sizeof(classname));
	if (!StrEqual(classname, "tf_ragdoll") || GetEntProp(old, Prop_Send, "m_bGib") != 0
		|| GetEntProp(old, Prop_Send, "m_bBecomeAsh") != 0 || GetEntProp(old, Prop_Send, "m_bGoldRagdoll") != 0)
	{
		return false;
	}
	if (!Titan_CanSpawnEntity())
	{
		return false;
	}
	int ragdoll = CreateEntityByName("tf_ragdoll");
	if (!Titan_IsValidEnt(ragdoll))
	{
		return false;
	}
	Titan_CopyRagdoll(old, ragdoll);
	SetEntProp(ragdoll, Prop_Send, "m_bGoldRagdoll", 1);
	SetEntProp(ragdoll, Prop_Send, "m_bIceRagdoll", 0);
	DispatchSpawn(ragdoll);
	ActivateEntity(ragdoll);
	SetEntPropEnt(victim, Prop_Send, "m_hRagdoll", ragdoll);
	RemoveEntity(old);
	return true;
}
