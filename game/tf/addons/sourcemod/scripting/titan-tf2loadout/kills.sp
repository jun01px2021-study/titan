// titan-tf2loadout: the Strange Parts that count kills on players (#1911), by
// TF2's own rules (Tf2L_KillCounts in pure.sp). titan-maps asks for each kill
// that counts, inside the same player_death (Weapons_StrangeKill). What the
// parts want to know of that kill is read just before, in the first hook of
// player_death, and only when the killer's weapon is a Strange one of their
// loadout. What a hit may end (a taunt, a fire, a Spy's cloak) is read as it lands.

/** `eventtype` of teamplay_flag_event: the carrier was killed. */
#define KILLS_FLAG_DEFENDED 3

/* The kill of the player_death that runs now, and whose it is: 0 when no Strange weapon made it. */
static Tf2Kill s_Kill;
static int s_iKiller;
/* A sentry gun made it. */
static bool s_bSentry;
/* At the last hit on this player. */
static bool s_bTaunting[MAXPLAYERS + 1];
static bool s_bBurning[MAXPLAYERS + 1];
static bool s_bCloaked[MAXPLAYERS + 1];
/* The control point (or cart) whose zone this player stands in, -1 for none. */
static int s_iPoint[MAXPLAYERS + 1] = { -1, ... };
/* When this player was last killed with the Intelligence on them. */
static int s_iCarrierTick[MAXPLAYERS + 1];

void Kills_Start()
{
	HookEvent("player_death", Kills_OnDeath, EventHookMode_Pre);
	HookEvent("teamplay_flag_event", Kills_OnFlag);
	HookEvent("teamplay_round_start", Kills_OnRoundStart, EventHookMode_PostNoCopy);
	HookEventEx("controlpoint_starttouch", Kills_OnPointEnter);
	HookEventEx("controlpoint_endtouch", Kills_OnPointLeave);
}

void Kills_Forget(int client)
{
	s_bTaunting[client] = false;
	s_bBurning[client] = false;
	s_bCloaked[client] = false;
	s_iPoint[client] = -1;
	s_iCarrierTick[client] = 0;
}

void Kills_Reset()
{
	s_iKiller = 0;
	for (int client = 0; client <= MaxClients; client++)
	{
		Kills_Forget(client);
	}
}

/** A hit lands on this player: what it may end. */
void Kills_OnHit(int victim)
{
	s_bTaunting[victim] = TF2_IsPlayerInCondition(victim, TFCond_Taunting);
	s_bBurning[victim] = TF2_IsPlayerInCondition(victim, TFCond_OnFire);
	s_bCloaked[victim] = TF2_GetPlayerClass(victim) == TFClass_Spy && (TF2_IsPlayerInCondition(victim, TFCond_Cloaked)
		|| GetEntPropFloat(victim, Prop_Send, "m_flInvisChangeCompleteTime") > GetGameTime());
}

/** The kill of the player_death that runs now was made by the killer's sentry gun. */
bool Kills_IsSentry()
{
	return s_bSentry;
}

/** The killer's weapon (at `i`) counts the kill on each of its parts it is one for. */
void Kills_CountParts(int client, int i)
{
	if (s_iKiller != client)
	{
		return;
	}
	for (int part = 0; part < Weapons_PartCount(i); part++)
	{
		int type = Weapons_PartType(i, part);
		if (Tf2L_KillCounts(type, s_Kill))
		{
			Counts_Part(client, i, type);
		}
	}
}

/* --------------------------------- events --------------------------------- */

public Action Kills_OnDeath(Event event, const char[] name, bool dontBroadcast)
{
	s_iKiller = 0;
	int victim = GetClientOfUserId(event.GetInt("userid"));
	int killer = GetClientOfUserId(event.GetInt("attacker"));
	s_bSentry = Tf2L_IsHuman(killer) && TitanTf2Loadout_IsSentryOf(event.GetInt("inflictor_entindex"), killer);
	if (victim == killer || !Tf2L_IsHuman(victim) || !Tf2L_IsHuman(killer))
	{
		return Plugin_Continue;
	}
	int i = Weapons_StrangeSlot(killer, TitanTf2Loadout_KillWeapon(event, killer));
	if (i != -1 && Weapons_PartCount(i) > 0)
	{
		Kills_ReadVictim(event, victim, Weapons_HasPart(i, TF2L_UNUSUAL_WORN));
		Kills_ReadKiller(killer, victim);
		s_iKiller = killer;
	}
	return Plugin_Continue;
}

/** Killed with the Intelligence: TF2 says so just before the player_death, when they no longer have it. */
public void Kills_OnFlag(Event event, const char[] name, bool dontBroadcast)
{
	int carrier = event.GetInt("carrier");
	if (event.GetInt("eventtype") == KILLS_FLAG_DEFENDED && carrier > 0 && carrier <= MaxClients)
	{
		s_iCarrierTick[carrier] = GetGameTickCount();
	}
}

public void Kills_OnRoundStart(Event event, const char[] name, bool dontBroadcast)
{
	for (int client = 1; client <= MaxClients; client++)
	{
		s_iPoint[client] = -1;
	}
}

public void Kills_OnPointEnter(Event event, const char[] name, bool dontBroadcast)
{
	int client = event.GetInt("player");
	if (client > 0 && client <= MaxClients)
	{
		s_iPoint[client] = event.GetInt("area");
	}
}

public void Kills_OnPointLeave(Event event, const char[] name, bool dontBroadcast)
{
	int client = event.GetInt("player");
	if (client > 0 && client <= MaxClients)
	{
		s_iPoint[client] = -1;
	}
}

/* ------------------------------ about the kill ----------------------------- */

static void Kills_ReadVictim(Event event, int victim, bool wantUnusual)
{
	int custom = event.GetInt("customkill");
	int flags = event.GetInt("death_flags");
	int water = GetEntProp(victim, Prop_Data, "m_nWaterLevel");
	int team = GetClientTeam(victim);
	s_Kill.victimClass = view_as<int>(TF2_GetPlayerClass(victim));
	s_Kill.headshot = custom == TF_CUSTOM_HEADSHOT || custom == TF_CUSTOM_PENETRATE_HEADSHOT || custom == TF_CUSTOM_HEADSHOT_DECAPITATION;
	s_Kill.tauntKill = Kills_IsTaunt(custom);
	s_Kill.gibbed = (flags & TF_DEATHFLAG_GIBBED) != 0;
	s_Kill.crit = event.GetInt("crit_type");
	s_Kill.domination = (flags & TF_DEATHFLAG_KILLERDOMINATION) != 0;
	s_Kill.revenge = (flags & TF_DEATHFLAG_KILLERREVENGE) != 0;
	s_Kill.streakEnded = event.GetInt("kill_streak_victim");
	s_Kill.airborne = (GetEntityFlags(victim) & FL_ONGROUND) == 0 && water == 0;
	s_Kill.submerged = water >= 3;
	s_Kill.cloaked = s_bCloaked[victim];
	s_Kill.fullCharge = Kills_HasFullCharge(victim);
	s_Kill.burning = s_bBurning[victim];
	s_Kill.taunting = s_bTaunting[victim];
	s_Kill.unusual = wantUnusual && Kills_WearsUnusual(victim);
	s_Kill.defended = s_iCarrierTick[victim] == GetGameTickCount() || Kills_IsCapturing(victim, team);
	s_Kill.halloween = TF2_IsHolidayActive(TFHoliday_Halloween);
	s_Kill.fullMoon = TF2_IsHolidayActive(TFHoliday_FullMoon);
	s_Kill.victory = GameRules_GetRoundState() == RoundState_TeamWin && GameRules_GetProp("m_iWinningTeam") != team;
}

static void Kills_ReadKiller(int killer, int victim)
{
	float from[3], to[3];
	GetClientAbsOrigin(killer, from);
	GetClientAbsOrigin(victim, to);
	s_Kill.distance = GetVectorDistance(from, to);
	s_Kill.killerAlive = IsPlayerAlive(killer);
	s_Kill.killerHealth = GetClientHealth(killer);
	s_Kill.killerMaxHealth = GetEntProp(GetPlayerResourceEntity(), Prop_Send, "m_iMaxHealth", _, killer);
	s_Kill.killerUbered = TF2_IsPlayerInCondition(killer, TFCond_Ubercharged) || TF2_IsPlayerInCondition(killer, TFCond_UberchargeFading);
	s_Kill.killerBlastJumping = TF2_IsPlayerInCondition(killer, TFCond_BlastJumping);
}

/** TF2's IsTauntDmg: the kill was made by a taunt. */
static bool Kills_IsTaunt(int custom)
{
	static const int taunts[] = {
		TF_CUSTOM_TAUNT_HADOUKEN, TF_CUSTOM_TAUNT_HIGH_NOON, TF_CUSTOM_TAUNT_GRAND_SLAM, TF_CUSTOM_TAUNT_FENCING,
		TF_CUSTOM_TAUNT_ARROW_STAB, TF_CUSTOM_TAUNT_GRENADE, TF_CUSTOM_TAUNT_BARBARIAN_SWING, TF_CUSTOM_TAUNT_UBERSLICE,
		TF_CUSTOM_TAUNT_ENGINEER_SMASH, TF_CUSTOM_TAUNT_ENGINEER_ARM, TF_CUSTOM_TAUNT_ARMAGEDDON,
		TF_CUSTOM_TAUNT_ALLCLASS_GUITAR_RIFF, TF_CUSTOM_TAUNTATK_GASBLAST, TF_CUSTOM_TAUNTATK_TRICKSHOT
	};
	for (int i = 0; i < sizeof(taunts); i++)
	{
		if (custom == taunts[i])
		{
			return true;
		}
	}
	return false;
}

static bool Kills_HasFullCharge(int client)
{
	int weapon = TF2_GetPlayerClass(client) == TFClass_Medic ? GetPlayerWeaponSlot(client, 1) : -1;
	return weapon != -1 && HasEntProp(weapon, Prop_Send, "m_flChargeLevel") && GetEntPropFloat(weapon, Prop_Send, "m_flChargeLevel") >= 1.0;
}

static bool Kills_WearsUnusual(int client)
{
	int entity = -1;
	while ((entity = FindEntityByClassname(entity, "tf_wearable*")) != -1)
	{
		if (GetEntPropEnt(entity, Prop_Send, "m_hOwnerEntity") == client && HasEntProp(entity, Prop_Send, "m_iEntityQuality")
			&& GetEntProp(entity, Prop_Send, "m_iEntityQuality") == TF2L_UNUSUAL)
		{
			return true;
		}
	}
	return false;
}

/** The player stands on a point, or by a cart, that their team can take now. */
static bool Kills_IsCapturing(int client, int team)
{
	int point = s_iPoint[client];
	int res = point < 0 || point >= 8 ? -1 : FindEntityByClassname(-1, "tf_objective_resource");
	return res != -1 && GetEntProp(res, Prop_Send, "m_iOwner", _, point) != team
		&& GetEntProp(res, Prop_Send, "m_bCPLocked", _, point) == 0
		&& GetEntProp(res, Prop_Send, "m_bTeamCanCap", _, point + team * 8) != 0;
}
