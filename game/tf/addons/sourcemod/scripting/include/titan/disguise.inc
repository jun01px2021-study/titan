// The titan look of a disguised Spy (#1841): enemies see on the Spy what the
// copied player wears, so the disguise does not give the Spy away. Each plugin
// that hangs something on a player (titles, trails, glowing dust, ...) copies
// its own part; this file tells it when. Who hides and who sees is in
// include/titan/hidden.inc.
//
// How to use it:
//   Titan_DisguiseInit(copy, end)            OnPluginStart
//   Titan_DisguiseOnCondition(c, cond, add)  TF2_OnConditionAdded and Removed, before the plugin's own work
//   Titan_DisguiseTick()                     a timer of the plugin, a few times a second
//   Titan_DisguiseReset(c)                   OnClientDisconnect
// `copy(spy, target, first)` runs when a disguise is complete (`first`), and on
// each tick while its target lives, so a title they change shows on the Spy too.
// It runs without a target never: nobody to copy shows nothing. The target may
// be dead at `first`. `end(spy)` runs once, at the moment the disguise goes, and
// before a new one is copied. When the target dies or leaves, neither runs: the
// last look stays until the disguise ends. Keep what you copied, not who from.
//
// What was copied is for the enemy team only: ask Titan_DisguiseSentTo in the
// transmit hook. Cloak, the Dead Ringer and the invisibilities hide it like
// anything else on a player: ask Titan_ShowsDisguise before you create it.
#if defined _titan_disguise_included
 #endinput
#endif
#define _titan_disguise_included

#include <titan/hidden>

typedef TitanDisguiseCopy = function void (int spy, int target, bool first);
typedef TitanDisguiseEnd = function void (int spy);

static TitanDisguiseCopy s_fnDisguiseCopy = INVALID_FUNCTION;
static TitanDisguiseEnd s_fnDisguiseEnd = INVALID_FUNCTION;
static bool s_bDisguiseOn[MAXPLAYERS + 1];
static int s_iDisguiseClass[MAXPLAYERS + 1];
static int s_iDisguiseTeam[MAXPLAYERS + 1];
static int s_iDisguiseTarget[MAXPLAYERS + 1];   // user id, 0 is nobody

stock void Titan_DisguiseInit(TitanDisguiseCopy copy, TitanDisguiseEnd end)
{
	s_fnDisguiseCopy = copy;
	s_fnDisguiseEnd = end;
}

/** `client` is disguised and this plugin follows it: their own look is hidden, the copied one is theirs. */
stock bool Titan_DisguiseOn(int client)
{
	return s_bDisguiseOn[client];
}

/** The copied look goes at once with this condition: cloak, the Dead Ringer or an invisibility on top of the disguise. */
stock bool Titan_DisguiseHides(TFCond condition)
{
	return condition != TFCond_Disguised && Titan_HidesCondition(condition);
}

/** The transmit rule for a copied look: only the enemies of `spy` get it, but not on a masked Spy of theirs. Both in game. */
stock bool Titan_DisguiseSentTo(int spy, int viewer)
{
	int team = GetClientTeam(viewer);
	return viewer != spy && Titan_SeesDisguise(GetClientTeam(spy), team)
		&& !Titan_DisguiseMasked(GetEntProp(spy, Prop_Send, "m_nDisguiseClass"), GetEntProp(spy, Prop_Send, "m_nDisguiseTeam"), team);
}

/** The disguise of `client` goes, with all that was copied. Nothing when there is none. */
stock void Titan_DisguiseReset(int client)
{
	if (!s_bDisguiseOn[client])
	{
		return;
	}
	s_bDisguiseOn[client] = false;
	s_iDisguiseTarget[client] = 0;
	Call_StartFunction(null, s_fnDisguiseEnd);
	Call_PushCell(client);
	Call_Finish();
}

/** Look at the disguise of `client` (in game) and do what it needs. */
stock void Titan_DisguiseLook(int client)
{
	bool now = IsPlayerAlive(client) && TF2_IsPlayerInCondition(client, TFCond_Disguised);
	if (!now && !s_bDisguiseOn[client])
	{
		return;
	}
	int class = now ? GetEntProp(client, Prop_Send, "m_nDisguiseClass") : 0;
	int team = now ? GetEntProp(client, Prop_Send, "m_nDisguiseTeam") : 0;
	int target = now ? Titan_DisguiseTarget(client) : 0;
	int userid = target != 0 ? GetClientUserId(target) : 0;
	TitanDisguiseStep step = Titan_DisguiseNext(s_bDisguiseOn[client], s_iDisguiseClass[client], s_iDisguiseTeam[client],
		s_iDisguiseTarget[client], now, class, team, userid, target != 0 && IsPlayerAlive(target));
	if (step == TitanDisguise_End || step == TitanDisguise_Start)
	{
		Titan_DisguiseReset(client);
	}
	if (step == TitanDisguise_Start)
	{
		s_bDisguiseOn[client] = true;
		s_iDisguiseClass[client] = class;
		s_iDisguiseTeam[client] = team;
		s_iDisguiseTarget[client] = userid;
	}
	if (target != 0 && (step == TitanDisguise_Start || step == TitanDisguise_Follow))
	{
		Call_StartFunction(null, s_fnDisguiseCopy);
		Call_PushCell(client);
		Call_PushCell(target);
		Call_PushCell(step == TitanDisguise_Start);
		Call_Finish();
	}
}

/** All disguises, from a timer of the plugin: what the targets changed, and a net for a missed event. */
stock void Titan_DisguiseTick()
{
	for (int client = 1; client <= MaxClients; client++)
	{
		if (IsClientInGame(client))
		{
			Titan_DisguiseLook(client);
		}
	}
}

/**
 * TF2_OnConditionAdded (`added`) and TF2_OnConditionRemoved. The game picks who
 * is copied right after it adds the condition, so a new disguise is read one
 * frame later; the own look is hidden already then. A disguise that ends goes
 * now.
 */
stock void Titan_DisguiseOnCondition(int client, TFCond condition, bool added)
{
	if (condition == TFCond_Disguised && !added)
	{
		Titan_DisguiseReset(client);
	}
	else if ((condition == TFCond_Disguised || condition == TFCond_Disguising) && IsClientInGame(client))
	{
		RequestFrame(Titan_DisguiseFrame, GetClientUserId(client));
	}
}

stock void Titan_DisguiseFrame(int userid)
{
	int client = GetClientOfUserId(userid);
	if (client > 0 && IsClientInGame(client))
	{
		Titan_DisguiseLook(client);
	}
}
