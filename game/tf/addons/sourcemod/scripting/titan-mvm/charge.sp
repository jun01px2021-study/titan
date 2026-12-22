// titan-mvm: charged robots (#883, ported from Renown's charge.inc and charge_look.inc,
// AGPL-3.0). On mvm_ maps (not Machine Attacks or the other special maps) some robots spawn
// Overcharged (blue), Megacharged (gold) or Chaos (purple, charge-chaos.sp): more health,
// damage and size, a tint and a stock Unusual effect. The chance grows each wave, drops for
// fewer defenders (titan's defender cut) and triples in an Overcharge Storm (charge-storm.sp).
// Sentry Busters, boss bar robots and titan-legends' legends are never charged. A defender who
// destroys one gets titan-economy XP (giantKill, half as giantAssist), capped a map.
//
// The factors and rules are in charge-pure.sp. Fire rate and move speed need tf2attributes
// (optional, charge-boost.sp): without it a charged robot only gets the health, damage and size.
//
// titan-mvm.sp calls Charge_Init, Charge_OnMapStart, Charge_OnMapEnd and Charge_OnDisconnect.

#define CHARGE_APPLY_DELAY 0.3      // after the spawn: the popfile, the scaling and legends are done
#define CHARGE_NOTICE_SECONDS 10.0  // one Megacharged line at most this often

ConVar g_cvCharge;
ConVar g_cvChargeChance;
ConVar g_cvChargeStep;
ConVar g_cvChargeMax;
ConVar g_cvChargeDefenders;
ConVar g_cvChargeXp;
ConVar g_cvChargeXpCap;

int g_iChargeTier[MAXPLAYERS + 1];
int g_iChargeMaxHealth[MAXPLAYERS + 1];
bool g_bChargeGiant[MAXPLAYERS + 1];
static bool g_bChargeRolled[MAXPLAYERS + 1];
static float g_fChargeBaseScale[MAXPLAYERS + 1];
static int g_iChargeParticle[MAXPLAYERS + 1];
static int g_iChargePaid[MAXPLAYERS + 1];
static float g_fChargeNoticeAt;

void Charge_Init()
{
	g_cvCharge = CreateConVar("titan_mvm_charge", "1", "Charged robots (#883): some robots of mvm_ maps spawn Overcharged, Megacharged or Chaos, with more health, damage and size (0 off)", _, true, 0.0, true, 1.0);
	g_cvChargeChance = CreateConVar("titan_mvm_charge_chance", "15", "Percent of robots charged on wave 1 with 6 or more defenders", _, true, 0.0, true, 100.0);
	g_cvChargeStep = CreateConVar("titan_mvm_charge_step", "1.5", "Percent more charged robots each wave after the first", _, true, 0.0, true, 20.0);
	g_cvChargeMax = CreateConVar("titan_mvm_charge_max", "30", "Most percent of robots charged on a wave (an Overcharge Storm triples it, at most 60)", _, true, 0.0, true, 100.0);
	g_cvChargeDefenders = CreateConVar("titan_mvm_charge_defenders", "10", "Percent fewer charged robots per defender below 6 (never under a quarter)", _, true, 0.0, true, 15.0);
	g_cvChargeXp = CreateConVar("titan_mvm_charge_xp", "5", "Base XP for destroying an Overcharged robot: Megacharged 3x, Chaos 6x, half to the assister (titan-economy giantKill and giantAssist)", _, true, 0.0, true, 100.0);
	g_cvChargeXpCap = CreateConVar("titan_mvm_charge_xp_cap", "150", "Most base XP one defender gets from charged robots a map (0 no cap)", _, true, 0.0, true, 5000.0);
	HookEvent("player_spawn", Event_ChargeSpawn);
	HookEvent("player_death", Event_ChargeDeath);
	Trait_Init();
	Storm_Init();
	CreateTimer(1.0, Timer_ChargeTick, _, TIMER_REPEAT);
	for (int client = 1; client <= MaxClients; client++)
	{
		Charge_Forget(client);
		if (IsClientInGame(client))
		{
			Charge_HookDamage(client);
		}
	}
}

void Charge_OnMapStart()
{
	for (int tier = CHARGE_OVER; tier < CHARGE_TIERS; tier++)
	{
		Titan_PrecacheParticle(g_sChargeParticles[tier]);
	}
	for (int client = 1; client <= MaxClients; client++)
	{
		Charge_Forget(client);
		g_iChargePaid[client] = 0;
	}
	g_fChargeNoticeAt = 0.0;
	Trait_OnMapStart();
	Storm_OnMapStart();
}

void Charge_OnMapEnd()
{
	for (int client = 1; client <= MaxClients; client++)
	{
		Charge_Forget(client);
	}
	Storm_OnMapEnd();
}

void Charge_OnDisconnect(int client)
{
	if (client < 1 || client > MaxClients)
	{
		return;
	}
	Charge_Clear(client, false);
	g_iChargePaid[client] = 0;
	g_bChargeRolled[client] = false;
}

/**
 * Charged robots roll on this map: titan_mvm_charge, an MvM mvm_ map, not Machine Attacks, and
 * not while Chaos mode (chaos.sp, #693) is on: it boosts the robots its own way.
 */
bool Charge_Active()
{
	return g_cvCharge.BoolValue && Mvm_MapContains("mvm_") && !Mvm_IsSpecial() && Mvm_Playing() && !g_bChaosOn;
}

bool Charge_IsRobot(int client)
{
	return client > 0 && client <= MaxClients && IsClientInGame(client) && IsFakeClient(client)
		&& !IsClientSourceTV(client) && !IsClientReplay(client) && GetClientTeam(client) == view_as<int>(TFTeam_Blue);
}

/** Sentry Busters, robots with the boss bar and titan-legends' legends stay as they are. */
static bool Charge_IsExempt(int client)
{
	char icon[64];
	if (HasEntProp(client, Prop_Send, "m_iszClassIcon"))
	{
		GetEntPropString(client, Prop_Send, "m_iszClassIcon", icon, sizeof(icon));
	}
	bool bossBar = HasEntProp(client, Prop_Send, "m_bUseBossHealthBar") && GetEntProp(client, Prop_Send, "m_bUseBossHealthBar") != 0;
	char title[MAX_NAME_LENGTH];
	GetClientName(client, title, sizeof(title));
	return Charge_IsExemptRobot(icon, bossBar, title);
}

static void Charge_HookDamage(int client)
{
	SDKUnhook(client, SDKHook_OnTakeDamage, Charge_OnTakeDamage);
	SDKHook(client, SDKHook_OnTakeDamage, Charge_OnTakeDamage);
}

public void Event_ChargeSpawn(Event event, const char[] name, bool dontBroadcast)
{
	int userid = event.GetInt("userid");
	int client = GetClientOfUserId(userid);
	if (client <= 0 || !IsClientInGame(client))
	{
		return;
	}
	Charge_HookDamage(client);
	// The bot's last robot: its effect follows it into this life unless it goes now.
	Charge_Clear(client, false);
	g_bChargeRolled[client] = false;
	if (Charge_Active() && Charge_IsRobot(client))
	{
		CreateTimer(CHARGE_APPLY_DELAY, Timer_ChargeRoll, userid, TIMER_FLAG_NO_MAPCHANGE);
	}
}

public Action Timer_ChargeRoll(Handle timer, int userid)
{
	int client = GetClientOfUserId(userid);
	if (client <= 0 || g_bChargeRolled[client] || !Charge_IsRobot(client) || !IsPlayerAlive(client) || !Charge_Active() || Charge_IsExempt(client))
	{
		return Plugin_Stop;
	}
	g_bChargeRolled[client] = true;
	float cut = Scale_Cut(Scale_Defenders(), g_cvChargeDefenders.FloatValue);
	int perMille = Charge_ForDefenders(Charge_PerMille(Mvm_CurrentWave(), g_cvChargeChance.FloatValue, g_cvChargeStep.FloatValue, g_cvChargeMax.FloatValue), cut);
	bool storm = Storm_Active();
	if (storm)
	{
		perMille = Charge_StormPerMille(perMille);
	}
	if (GetRandomInt(1, 1000) > perMille)
	{
		return Plugin_Stop;
	}
	Charge_Apply(client, Charge_ForRoll(GetRandomInt(1, 100), storm, Trait_On()));
	return Plugin_Stop;
}

/** Charges a living robot: health, size, look, fire rate and speed, then the Chaos traits. */
void Charge_Apply(int client, int tier)
{
	if (!Charge_ValidTier(tier))
	{
		return;
	}
	Charge_Clear(client, true);
	bool giant = GetEntProp(client, Prop_Send, "m_bIsMiniBoss") != 0;
	g_iChargeTier[client] = tier;
	g_bChargeGiant[client] = giant;
	g_iChargeMaxHealth[client] = Charge_MaxHealth(Charge_BaseMaxHealth(client), tier, giant);
	SDKHook(client, SDKHook_GetMaxHealth, Charge_OnGetMaxHealth);
	SetEntityHealth(client, g_iChargeMaxHealth[client]);

	g_fChargeBaseScale[client] = GetEntPropFloat(client, Prop_Send, "m_flModelScale");
	Charge_SetScale(client, Charge_Scale(g_fChargeBaseScale[client], tier, giant));
	SetEntityRenderColor(client, g_iChargeColor[tier][0], g_iChargeColor[tier][1], g_iChargeColor[tier][2], 255);
	Charge_Attach(client, g_sChargeParticles[tier]);
	Charge_Boost(client, tier);
	if (tier == CHARGE_CHAOS)
	{
		Trait_Roll(client);
	}
	Charge_Announce(client, tier);
}

/**
 * Takes a robot's charge off. `alive`: it stays in play (a legend took it over, or the
 * convar went off), so its size and fire rate go back too; a dead robot's go with its body.
 */
void Charge_Clear(int client, bool alive)
{
	int tier = g_iChargeTier[client];
	Trait_Clear(client, alive);
	Charge_KillParticle(client);
	if (tier != CHARGE_NONE && IsClientInGame(client))
	{
		SDKUnhook(client, SDKHook_GetMaxHealth, Charge_OnGetMaxHealth);
		Charge_Untint(client, tier);
		Charge_Unboost(client, tier);
		if (alive && IsPlayerAlive(client))
		{
			Charge_SetScale(client, g_fChargeBaseScale[client]);
		}
	}
	Charge_Forget(client);
}

/** Only the state: on a map change the entities are gone already. */
static void Charge_Forget(int client)
{
	g_iChargeTier[client] = CHARGE_NONE;
	g_iChargeMaxHealth[client] = 0;
	g_bChargeGiant[client] = false;
	g_fChargeBaseScale[client] = 1.0;
	g_iChargeParticle[client] = INVALID_ENT_REFERENCE;
	Charge_ForgetBoost(client);
	Trait_Forget(client);
}

/** The robot's max health before the charge: the popfile, defender scaling and x1000 included. */
static int Charge_BaseMaxHealth(int client)
{
	int base = GetClientHealth(client);
	int own = GetEntProp(client, Prop_Data, "m_iMaxHealth");
	if (own > base)
	{
		base = own;
	}
	int resource = GetPlayerResourceEntity();
	if (resource > 0 && IsValidEntity(resource))
	{
		int shown = GetEntProp(resource, Prop_Send, "m_iMaxHealth", _, client);
		if (shown > base)
		{
			base = shown;
		}
	}
	return base;
}

public Action Charge_OnGetMaxHealth(int entity, int &maxhealth)
{
	if (entity < 1 || entity > MaxClients || g_iChargeMaxHealth[entity] <= 0)
	{
		return Plugin_Continue;
	}
	maxhealth = g_iChargeMaxHealth[entity];
	return Plugin_Changed;
}

public Action Charge_OnTakeDamage(int victim, int &attacker, int &inflictor, float &damage, int &damagetype)
{
	bool changed = false;
	if (attacker != victim && attacker >= 1 && attacker <= MaxClients && g_iChargeTier[attacker] != CHARGE_NONE
		&& Mvm_IsHuman(victim) && GetClientTeam(victim) == view_as<int>(TFTeam_Red))
	{
		damage *= Charge_DamageFactor(g_iChargeTier[attacker], g_bChargeGiant[attacker]);
		changed = true;
	}
	if (Trait_OnHit(victim, attacker, damage, damagetype))
	{
		changed = true;
	}
	return changed ? Plugin_Changed : Plugin_Continue;
}

public void Event_ChargeDeath(Event event, const char[] name, bool dontBroadcast)
{
	if ((event.GetInt("death_flags") & TF_DEATHFLAG_DEADRINGER) != 0)
	{
		return;
	}
	int victim = GetClientOfUserId(event.GetInt("userid"));
	if (victim <= 0 || g_iChargeTier[victim] == CHARGE_NONE)
	{
		return;
	}
	int tier = g_iChargeTier[victim];
	bool storm = Storm_Active();
	Trait_OnDeath(victim, g_iChargeMaxHealth[victim]);
	char label[32];
	Charge_ClassName(victim, label, sizeof(label));
	Charge_Clear(victim, false);
	Charge_Reward(tier, storm, label, GetClientOfUserId(event.GetInt("attacker")), GetClientOfUserId(event.GetInt("assister")));
}

/** XP to the defender who destroyed it and half to the assister; Megacharged and Chaos kills are named. */
static void Charge_Reward(int tier, bool storm, const char[] label, int attacker, int assister)
{
	int xp = Charge_KillXp(g_cvChargeXp.IntValue, tier, storm);
	bool killed = Charge_Pay(attacker, xp, "giantKill");
	if (assister != attacker)
	{
		Charge_Pay(assister, xp / 2, "giantAssist");
	}
	if (!killed || tier < CHARGE_MEGA)
	{
		return;
	}
	char who[256];
	TitanChat_StyledName(attacker, who, sizeof(who));
	Titan_PrintNamed(0, "\x01%s%s destroyed a %s%s %s%s", TITAN_COLOR_DEFAULT, who, g_sChargeChat[tier], g_sChargeNames[tier], label, TITAN_COLOR_DEFAULT);
}

/** Pays a defender on RED at most titan_mvm_charge_xp_cap base XP a map; false for anyone else. */
static bool Charge_Pay(int client, int baseXp, const char[] reason)
{
	if (!Mvm_IsHuman(client) || GetClientTeam(client) != view_as<int>(TFTeam_Red))
	{
		return false;
	}
	if (baseXp > 0 && GetFeatureStatus(FeatureType_Native, "TitanEconomy_AwardXP") == FeatureStatus_Available)
	{
		int pay = Run_Reward(baseXp, g_iChargePaid[client], g_cvChargeXpCap.IntValue);
		if (pay > 0)
		{
			g_iChargePaid[client] += pay;
			TitanEconomy_AwardXP(client, pay * 1000, reason);
		}
	}
	return true;
}

/** Every second: robots that became exempt lose the charge, Chaos traits tick, a Storm may end. */
public Action Timer_ChargeTick(Handle timer)
{
	float now = GetGameTime();
	Storm_Tick(now);
	for (int client = 1; client <= MaxClients; client++)
	{
		if (g_iChargeTier[client] == CHARGE_NONE || !IsClientInGame(client) || !IsPlayerAlive(client))
		{
			continue;
		}
		if (!g_cvCharge.BoolValue || !Charge_IsRobot(client) || Charge_IsExempt(client))
		{
			Charge_Clear(client, true);
			continue;
		}
		Trait_Tick(client, now);
	}
	return Plugin_Continue;
}

/** "Megacharged Heavy: 4.5x health" in gold, at most one every 10 s; Chaos always, with its traits. */
static void Charge_Announce(int client, int tier)
{
	if (tier < CHARGE_MEGA)
	{
		return;
	}
	char label[32];
	Charge_ClassName(client, label, sizeof(label));
	if (tier == CHARGE_CHAOS)
	{
		char traits[96];
		Charge_TraitLine(Trait_Traits(client), traits, sizeof(traits));
		Titan_PrintPlainAll("%s%s %s%s: %s", g_sChargeChat[tier], g_sChargeNames[tier], label, TITAN_COLOR_DEFAULT, traits);
		Trait_ArrivalSound();
		return;
	}
	float now = GetGameTime();
	if (!Charge_NoticeDue(now, g_fChargeNoticeAt, CHARGE_NOTICE_SECONDS))
	{
		return;
	}
	g_fChargeNoticeAt = now + CHARGE_NOTICE_SECONDS;
	Titan_PrintPlainAll("%s%s %s%s: %.1fx health", g_sChargeChat[tier], g_sChargeNames[tier], label, TITAN_COLOR_DEFAULT, Charge_HealthFactor(tier, g_bChargeGiant[client]));
}

/** "Heavy", "Giant Soldier". */
static void Charge_ClassName(int client, char[] out, int maxlen)
{
	int index = view_as<int>(TF2_GetPlayerClass(client));
	if (index < 0 || index >= sizeof(g_sChargeClassNames))
	{
		index = 0;
	}
	bool giant = g_bChargeGiant[client] || GetEntProp(client, Prop_Send, "m_bIsMiniBoss") != 0;
	FormatEx(out, maxlen, "%s%s", giant ? "Giant " : "", g_sChargeClassNames[index]);
}

static void Charge_SetScale(int client, float scale)
{
	char value[24];
	FormatEx(value, sizeof(value), "%.3f 0", scale > 0.0 ? scale : 1.0);
	SetVariantString(value);
	AcceptEntityInput(client, "SetModelScale");
}

/** A stock Unusual effect at head height that follows the robot. No outline: not seen through walls. */
static void Charge_Attach(int client, const char[] effect)
{
	float eye[3];
	GetClientEyePosition(client, eye);
	int particle = Titan_CreateParticleAt(effect, eye);
	if (particle != -1)
	{
		Titan_SetParent(client, particle);
		g_iChargeParticle[client] = EntIndexToEntRef(particle);
	}
}

static void Charge_KillParticle(int client)
{
	int particle = EntRefToEntIndex(g_iChargeParticle[client]);
	if (particle > MaxClients && IsValidEntity(particle))
	{
		AcceptEntityInput(particle, "Kill");
	}
	g_iChargeParticle[client] = INVALID_ENT_REFERENCE;
}

/** Back to white, unless something else (a legend) has painted the robot since. */
static void Charge_Untint(int client, int tier)
{
	int r, g, b, a;
	GetEntityRenderColor(client, r, g, b, a);
	if (r == g_iChargeColor[tier][0] && g == g_iChargeColor[tier][1] && b == g_iChargeColor[tier][2])
	{
		SetEntityRenderColor(client, 255, 255, 255, a);
	}
}
