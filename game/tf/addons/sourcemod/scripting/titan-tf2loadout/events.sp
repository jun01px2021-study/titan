// titan-tf2loadout: when a Strange item's own counter goes up (#1911), kills on
// players left out (weapons.sp). By TF2's own rules: what is done to or for
// another player counts for people only, never for bots.

/** Item number of the Vaccinator: TF2 counts every fourth of its charges. */
#define EVENTS_VACCINATOR 998
#define EVENTS_VACCINATOR_CHARGES 4
/** `bonuseffect` of player_hurt: a Double Donk of the Loose Cannon. */
#define EVENTS_DOUBLE_DONK 2
/** How often food and points are looked at. */
#define EVENTS_LOOK 0.5

static int s_iVaccinations[MAXPLAYERS + 1];
/* When they cloaked, 0.0 while they are not, and the part of a second left over from before. */
static float s_flCloaked[MAXPLAYERS + 1];
static float s_flCloakRest[MAXPLAYERS + 1];
/* The food in their hands at the last look, how much was left of it and whether they taunted (ate). */
static int s_iFoodRef[MAXPLAYERS + 1];
static int s_iFoodLeft[MAXPLAYERS + 1];
static bool s_bAte[MAXPLAYERS + 1];
/* Their points on the scoreboard at the last look, -1 for not known. */
static int s_iScore[MAXPLAYERS + 1] = { -1, ... };

void Events_Start()
{
	HookEvent("player_chargedeployed", Events_OnUber);
	HookEvent("player_death", Events_OnDeath);
	HookEvent("player_hurt", Events_OnHurt);
	HookEvent("player_teleported", Events_OnTeleported);
	HookEvent("deploy_buff_banner", Events_OnBanner);
	HookEvent("object_destroyed", Events_OnBuildingDestroyed);
	Events_HookMessage("PlayerJarated", Events_OnJarated);
	Events_HookMessage("PlayerShieldBlocked", Events_OnShieldBlocked);
	CreateTimer(EVENTS_LOOK, Events_LookTimer, _, TIMER_REPEAT);
}

static void Events_HookMessage(const char[] name, MsgHook hook)
{
	UserMsg id = GetUserMessageId(name);
	if (id != INVALID_MESSAGE_ID)
	{
		HookUserMessage(id, hook);
	}
}

void Events_Forget(int client)
{
	s_iVaccinations[client] = 0;
	s_flCloaked[client] = 0.0;
	s_flCloakRest[client] = 0.0;
	s_iFoodRef[client] = INVALID_ENT_REFERENCE;
	s_iFoodLeft[client] = 0;
	s_bAte[client] = false;
	s_iScore[client] = -1;
}

void Events_Reset()
{
	for (int client = 0; client <= MaxClients; client++)
	{
		Events_Forget(client);
	}
}

/** Two different people who both play. */
static bool Events_Both(int client, int other)
{
	return client != other && Parts_Plays(client) && Parts_Plays(other);
}

static int Events_InHands(int client)
{
	return GetEntPropEnt(client, Prop_Send, "m_hActiveWeapon");
}

/* --------------------------------- events --------------------------------- */

public void Events_OnUber(Event event, const char[] name, bool dontBroadcast)
{
	int medic = GetClientOfUserId(event.GetInt("userid"));
	if (!Events_Both(medic, GetClientOfUserId(event.GetInt("targetid"))))
	{
		return;
	}
	int gun = Events_InHands(medic);
	if (gun > MaxClients && GetEntProp(gun, Prop_Send, "m_iItemDefinitionIndex") == EVENTS_VACCINATOR)
	{
		s_iVaccinations[medic]++;
		if (s_iVaccinations[medic] % EVENTS_VACCINATOR_CHARGES != 0)
		{
			return;
		}
	}
	Counters_Count(medic, TF2L_UBERS);
}

/** Assists, kills by a sentry gun, and a Dead Ringer's fake death. */
public void Events_OnDeath(Event event, const char[] name, bool dontBroadcast)
{
	int victim = GetClientOfUserId(event.GetInt("userid"));
	int killer = GetClientOfUserId(event.GetInt("attacker"));
	if (!Parts_Plays(victim))
	{
		return;
	}
	if (event.GetInt("death_flags") & TF_DEATHFLAG_DEADRINGER)
	{
		if (Events_Both(killer, victim))
		{
			Counters_Count(victim, TF2L_FEIGNED);
		}
		return;
	}
	int assister = GetClientOfUserId(event.GetInt("assister"));
	if (Events_Both(assister, victim))
	{
		Events_CountInHands(assister, TF2L_ASSISTS);
	}
	if (Events_Both(killer, victim) && TitanTf2Loadout_IsSentryOf(event.GetInt("inflictor_entindex"), killer))
	{
		Counters_Count(killer, TF2L_SENTRY);
		Events_CountInHands(killer, TF2L_WRANGLED);
	}
}

/** For the item in their hands, when that one counts it. */
static void Events_CountInHands(int client, int type)
{
	int weapon = Events_InHands(client);
	if (weapon > MaxClients)
	{
		Counters_Count(client, type, _, weapon);
	}
}

public void Events_OnHurt(Event event, const char[] name, bool dontBroadcast)
{
	if (event.GetInt("bonuseffect") != EVENTS_DOUBLE_DONK)
	{
		return;
	}
	int attacker = GetClientOfUserId(event.GetInt("attacker"));
	if (Events_Both(attacker, GetClientOfUserId(event.GetInt("userid"))))
	{
		Counters_Count(attacker, TF2L_DONKS);
	}
}

public void Events_OnTeleported(Event event, const char[] name, bool dontBroadcast)
{
	int builder = GetClientOfUserId(event.GetInt("builderid"));
	if (Events_Both(builder, GetClientOfUserId(event.GetInt("userid"))))
	{
		Counters_Count(builder, TF2L_TELEPORTED);
	}
}

public void Events_OnBanner(Event event, const char[] name, bool dontBroadcast)
{
	int client = GetClientOfUserId(event.GetInt("buff_owner"));
	if (Parts_Plays(client))
	{
		Counters_Count(client, TF2L_BANNERS);
	}
}

/** A building went down with a Sapper on it, whoever destroyed it. */
public void Events_OnBuildingDestroyed(Event event, const char[] name, bool dontBroadcast)
{
	int building = event.GetInt("index");
	int owner = GetClientOfUserId(event.GetInt("userid"));
	if (event.GetInt("objecttype") == PARTS_SAPPER || building <= MaxClients || !Parts_Plays(owner))
	{
		return;
	}
	int sapper = -1;
	while ((sapper = FindEntityByClassname(sapper, "obj_attachment_sapper")) != -1)
	{
		if (GetEntPropEnt(sapper, Prop_Send, "m_hBuiltOnEntity") == building)
		{
			int spy = GetEntPropEnt(sapper, Prop_Send, "m_hBuilder");
			if (Events_Both(spy, owner))
			{
				Counters_Count(spy, TF2L_SAPPED);
			}
			return;
		}
	}
}

/* ------------------------------ user messages ------------------------------ */

/* Nothing may be sent while a user message goes out, and a new rank is one: both wait for the next frame. */

/** Two players as one number, for RequestFrame. */
static int Events_Pack(int client, int other)
{
	return client << 8 | other;
}

public Action Events_OnJarated(UserMsg id, BfRead msg, const int[] players, int playersNum, bool reliable, bool init)
{
	int thrower = msg.ReadByte();
	int victim = msg.ReadByte();
	RequestFrame(Events_Jarated, Events_Pack(thrower, victim));
	return Plugin_Continue;
}

public void Events_Jarated(any pair)
{
	int thrower = pair >> 8;
	if (!Titan_IsMvM() && Events_Both(thrower, pair & 0xFF))
	{
		Counters_Count(thrower, TF2L_SODDEN);
	}
}

/** The first player is the Spy whose knife was stopped, the second one wears the shield. */
public Action Events_OnShieldBlocked(UserMsg id, BfRead msg, const int[] players, int playersNum, bool reliable, bool init)
{
	int spy = msg.ReadByte();
	int wearer = msg.ReadByte();
	RequestFrame(Events_ShieldBlocked, Events_Pack(spy, wearer));
	return Plugin_Continue;
}

public void Events_ShieldBlocked(any pair)
{
	int wearer = pair & 0xFF;
	if (Events_Both(wearer, pair >> 8))
	{
		Counters_Count(wearer, TF2L_SHOCKED);
	}
}

/* ----------------------------------- hits ---------------------------------- */

void Events_OnClientPutInServer(int client)
{
	if (!IsFakeClient(client))
	{
		SDKHook(client, SDKHook_TraceAttack, Events_OnTrace);
	}
}

/** The Disciplinary Action on a teammate; the Holiday Punch may make an enemy laugh, which shows a frame later. */
public Action Events_OnTrace(int victim, int &attacker, int &inflictor, float &damage, int &damagetype, int &ammotype, int hitbox, int hitgroup)
{
	if (!Tf2L_IsHuman(attacker) || attacker == victim)
	{
		return Plugin_Continue;
	}
	int weapon = Events_InHands(attacker);
	if (GetClientTeam(attacker) == GetClientTeam(victim))
	{
		if (Counters_Has(attacker, weapon, TF2L_WHIPPED) && Events_Both(attacker, victim))
		{
			Counters_Count(attacker, TF2L_WHIPPED, _, weapon);
		}
	}
	else if ((damagetype & DMG_CRIT) != 0 && Counters_Has(attacker, weapon, TF2L_TICKLED)
		&& !TF2_IsPlayerInCondition(victim, TFCond_Taunting))
	{
		RequestFrame(Events_Tickled, Events_Pack(attacker, victim));
	}
	return Plugin_Continue;
}

public void Events_Tickled(any pair)
{
	int attacker = pair >> 8;
	int victim = pair & 0xFF;
	if (Events_Both(attacker, victim) && TF2_IsPlayerInCondition(victim, TFCond_Taunting))
	{
		Counters_Count(attacker, TF2L_TICKLED);
	}
}

/* ---------------------------------- cloak ---------------------------------- */

void Events_OnConditionAdded(int client, TFCond condition)
{
	if (condition == TFCond_Cloaked && Parts_Plays(client))
	{
		s_flCloaked[client] = GetGameTime();
	}
}

/** Whole seconds count; what is left over waits for the next time. */
void Events_OnConditionRemoved(int client, TFCond condition)
{
	if (condition != TFCond_Cloaked || s_flCloaked[client] == 0.0)
	{
		return;
	}
	float time = GetGameTime() - s_flCloaked[client] + s_flCloakRest[client];
	int seconds = RoundToFloor(time);
	s_flCloaked[client] = 0.0;
	s_flCloakRest[client] = time - float(seconds);
	if (Parts_Plays(client))
	{
		Counters_Count(client, TF2L_CLOAKED, seconds);
	}
}

/* ------------------------------ food and points ---------------------------- */

public Action Events_LookTimer(Handle timer)
{
	int res = GetPlayerResourceEntity();
	for (int client = 1; client <= MaxClients; client++)
	{
		if (Tf2L_IsHuman(client))
		{
			bool plays = Parts_Plays(client);
			Events_LookAtFood(client, plays);
			Events_LookAtScore(client, plays, res);
		}
	}
	return Plugin_Continue;
}

/** Eaten: one less of it while they taunt. Thrown to a teammate is no meal. */
static void Events_LookAtFood(int client, bool plays)
{
	int food = Events_InHands(client);
	int type = Counters_Has(client, food, TF2L_EATEN) ? GetEntProp(food, Prop_Send, "m_iPrimaryAmmoType") : -1;
	if (type < 0)
	{
		s_iFoodRef[client] = INVALID_ENT_REFERENCE;
		return;
	}
	int left = GetEntProp(client, Prop_Send, "m_iAmmo", _, type);
	bool taunts = TF2_IsPlayerInCondition(client, TFCond_Taunting);
	if (plays && EntRefToEntIndex(s_iFoodRef[client]) == food && left < s_iFoodLeft[client] && (taunts || s_bAte[client]))
	{
		Counters_Count(client, TF2L_EATEN, _, food);
	}
	s_iFoodRef[client] = EntIndexToEntRef(food);
	s_iFoodLeft[client] = left;
	s_bAte[client] = taunts;
}

/** Points of the scoreboard, for hats. They start again at 0 with a new match. */
static void Events_LookAtScore(int client, bool plays, int res)
{
	int score = res == -1 ? -1 : GetEntProp(res, Prop_Send, "m_iTotalScore", _, client);
	if (plays && score != -1 && s_iScore[client] != -1)
	{
		Counters_Count(client, TF2L_POINTS, score - s_iScore[client]);
	}
	s_iScore[client] = score;
}
