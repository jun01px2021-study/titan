// Who is AFK, for every plugin that asks: votes (#1408), the AFK sprite, MvM
// auto-ready, the HUD, XP, Hot Potato and staff presence (#1418). The state is the
// one that puts "AFK | " on a name (titan-players/idle.sp: idlesystem plus `!afk`).
// Without titan-players idlesystem alone decides; without both nobody is AFK.
//
// Include it with REQUIRE_PLUGIN undefined. With TITAN_AFK_WATCH defined first,
// the include has the public forwards itself and the plugin writes
// `void TitanAfk_OnChanged(int client, bool afk)`, called one frame later.
#if defined _titan_afk_included
 #endinput
#endif
#define _titan_afk_included

#include <idlesystem>

/** Seconds a player who used a vote counts as active without pressing a key. */
#define TITAN_AFK_HOLD 60.0

/** Input ignored this long after `!afk` (keys still held while typing it). */
#define TITAN_AFK_MANUAL_GRACE 2.0

/** Is this player AFK now? False for bots and players not in game. */
native bool Titan_IsClientAfk(int client);

/** Seconds since the player went AFK with `!afk`; -1.0 when not AFK by hand. */
native float Titan_GetManualAfkTime(int client);

/** The player used a vote command or menu: active again at once. */
native void Titan_SetClientActive(int client);

/** The player went AFK. */
forward void Titan_OnClientAfk(int client);

/** The player came back. */
forward void Titan_OnClientBack(int client);

stock bool TitanAfk_HasPlayers()
{
	return GetFeatureStatus(FeatureType_Native, "Titan_IsClientAfk") == FeatureStatus_Available;
}

/** Without titan-players: the "used a vote" stamp of this plugin. */
stock bool TitanAfk_Held(int client, bool hold = false)
{
	static float until[MAXPLAYERS + 1];
	if (hold)
	{
		until[client] = GetEngineTime() + TITAN_AFK_HOLD;
	}
	return GetEngineTime() < until[client];
}

stock bool TitanAfk_Is(int client)
{
	if (client < 1 || client > MaxClients || !IsClientInGame(client) || IsFakeClient(client))
	{
		return false;
	}
	if (TitanAfk_HasPlayers())
	{
		return Titan_IsClientAfk(client);
	}
	return GetFeatureStatus(FeatureType_Native, "IdleSys_IsClientIdle") == FeatureStatus_Available
		&& !TitanAfk_Held(client) && IdleSys_IsClientIdle(client);
}

/** Seconds since `!afk`; -1.0 when not AFK by hand, or without titan-players. */
stock float TitanAfk_ManualFor(int client)
{
	if (client < 1 || client > MaxClients
		|| GetFeatureStatus(FeatureType_Native, "Titan_GetManualAfkTime") != FeatureStatus_Available)
	{
		return -1.0;
	}
	return Titan_GetManualAfkTime(client);
}

/**
 * Idle server (`titan_idle 1`, #1530): AFK players stand in the enemy spawn for strange weapons
 * (game/server/plugins/achievement_strange.sp), so what is done to one pays nothing: no contract
 * progress, no drops. titan-economy gives no XP for an AFK player on any server. Not in the first
 * seconds after `!afk`, so nobody takes a kill away by typing it.
 */
stock bool TitanAfk_NoPay(int client)
{
	static ConVar idle;
	if (idle == null)
	{
		idle = FindConVar("titan_idle");
	}
	if (idle == null || !idle.BoolValue || !TitanAfk_Is(client))
	{
		return false;
	}
	float manual = TitanAfk_ManualFor(client);
	return manual < 0.0 || manual > TITAN_AFK_MANUAL_GRACE;
}

/** Call it when a player uses a vote command or menu. */
stock void TitanAfk_Touch(int client)
{
	if (client < 1 || client > MaxClients || !IsClientInGame(client) || IsFakeClient(client))
	{
		return;
	}
	if (TitanAfk_HasPlayers())
	{
		Titan_SetClientActive(client);
		return;
	}
	TitanAfk_Held(client, true);
}

/** Humans in game who are not AFK; `afk` gets the number who are. */
stock int TitanAfk_Count(int &afk)
{
	int active;
	afk = 0;
	for (int i = 1; i <= MaxClients; i++)
	{
		if (!IsClientInGame(i) || IsFakeClient(i))
		{
			continue;
		}
		if (TitanAfk_Is(i))
		{
			afk++;
		}
		else
		{
			active++;
		}
	}
	return active;
}

/** Votes needed of `active` players; 0 (never met) with nobody active. */
stock int TitanAfk_Needed(int active, float share)
{
	if (active < 1)
	{
		return 0;
	}
	int needed = RoundToCeil(float(active) * share);
	return needed > 1 ? needed : 1;
}

/** Zero votes or zero active players never pass. */
stock bool TitanAfk_Met(int votes, int needed)
{
	return votes > 0 && needed > 0 && votes >= needed;
}

#if defined TITAN_AFK_WATCH
public void Titan_OnClientAfk(int client)
{
	RequestFrame(TitanAfk_FrameAway, GetClientUserId(client));
}

public void Titan_OnClientBack(int client)
{
	RequestFrame(TitanAfk_FrameBack, GetClientUserId(client));
}

public void IdleSys_OnClientIdle(int client)
{
	if (!TitanAfk_HasPlayers())
	{
		RequestFrame(TitanAfk_FrameAway, GetClientUserId(client));
	}
}

public void IdleSys_OnClientReturn(int client, int time)
{
	if (!TitanAfk_HasPlayers())
	{
		RequestFrame(TitanAfk_FrameBack, GetClientUserId(client));
	}
}

public void TitanAfk_FrameAway(any userid)
{
	int client = GetClientOfUserId(userid);
	if (client > 0 && TitanAfk_Is(client))
	{
		TitanAfk_OnChanged(client, true);
	}
}

public void TitanAfk_FrameBack(any userid)
{
	int client = GetClientOfUserId(userid);
	if (client > 0 && IsClientInGame(client) && !TitanAfk_Is(client))
	{
		TitanAfk_OnChanged(client, false);
	}
}
#endif

public SharedPlugin __pl_titan_afk = { name = "titan-afk", file = "titan-players.smx",
#if defined REQUIRE_PLUGIN
	required = 1,
#else
	required = 0,
#endif
};

#if !defined REQUIRE_PLUGIN
public void __pl_titan_afk_SetNTVOptional()
{
	MarkNativeAsOptional("Titan_IsClientAfk");
	MarkNativeAsOptional("Titan_GetManualAfkTime");
	MarkNativeAsOptional("Titan_SetClientActive");
}
#endif
