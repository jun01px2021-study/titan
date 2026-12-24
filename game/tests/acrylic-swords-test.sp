// Gives the Acrylic Swords of titan.tf to a Demoman (a bot), for game/tests/acrylic-swords.sh (titantf/titan#1650). Never
// on a live server. This is the whole of titan-robotweapons with two changes: a bot counts as a player, and the site's
// answer comes from acrylic-swords.json, which a test of the site keeps equal to what the site really sends.
//
//   sword_pick <1|5>  the answer with that sword, then a resupply
//   sword_out         the sword in the hands
//   sword_swing       a Scout stands in front of the Demoman, who swings for 2 seconds; the next time on another side
//   sword_die         the Demoman dies and spawns again
//   sword_state       what the Demoman has in the melee slot, and the size of the hands
#pragma semicolon 1
#pragma newdecls required

#include <sourcemod>
#include <sdktools>
#include <sdkhooks>
#include <tf2>
#include <tf2_stocks>

bool Swords_IsFake(int client)
{
	return client < 0;
}

#define IsFakeClient Swords_IsFake
#define OnPluginStart RobotWeapons_OnPluginStart
#include "titan-robotweapons.sp"
#undef OnPluginStart
#undef IsFakeClient

#define ANSWERS "addons/sourcemod/data/acrylic-swords.json"
#define FIRE_ATTRIBUTE 134

float g_flSwingUntil;
float g_flYaw;

public void OnPluginStart()
{
	RobotWeapons_OnPluginStart();
	RegServerCmd("sword_pick", Swords_Pick);
	RegServerCmd("sword_out", Swords_Out);
	RegServerCmd("sword_swing", Swords_Swing);
	RegServerCmd("sword_die", Swords_Die);
	RegServerCmd("sword_state", Swords_State);
	HookEvent("player_hurt", Swords_OnHurt);
	LogMessage("Sword test: ready");
}

static int Swords_Player(TFClassType class)
{
	for (int client = 1; client <= MaxClients; client++)
	{
		if (IsClientInGame(client) && TF2_GetPlayerClass(client) == class)
		{
			return client;
		}
	}
	SetFailState("Sword test: the bot is missing");
	return 0;
}

public Action Swords_Pick(int args)
{
	char key[16];
	GetCmdArg(1, key, sizeof(key));
	Format(key, sizeof(key), "level%s", key);
	int client = Swords_Player(TFClass_DemoMan);
	JSONObject all = JSONObject.FromFile(ANSWERS);
	JSONObject answer = view_as<JSONObject>(all.Get(key));
	Loadout_OnWeapons(200, answer, "", GetClientUserId(client));
	delete answer;
	delete all;
	TF2_RegeneratePlayer(client);
	return Plugin_Handled;
}

public Action Swords_Out(int args)
{
	Titan_SwitchToSlot(Swords_Player(TFClass_DemoMan), 2);
	return Plugin_Handled;
}

public Action Swords_Swing(int args)
{
	int demo = Swords_Player(TFClass_DemoMan);
	int scout = Swords_Player(TFClass_Scout);
	if (!IsPlayerAlive(scout))
	{
		TF2_RespawnPlayer(scout);
	}
	float from[3], to[3], low[3] = { -24.0, -24.0, 0.0 }, high[3] = { 24.0, 24.0, 82.0 };
	GetClientAbsOrigin(demo, from);
	from[2] += 4.0;
	static int side; // a side can look free and still be out of reach, so the next swing starts at the one after it
	for (int tried = 0; tried < 8; tried++)
	{
		g_flYaw = 45.0 * side;
		side = (side + 1) % 8;
		to[0] = from[0] + 60.0 * Cosine(DegToRad(g_flYaw));
		to[1] = from[1] + 60.0 * Sine(DegToRad(g_flYaw));
		to[2] = from[2];
		TR_TraceHullFilter(from, to, low, high, MASK_PLAYERSOLID, Swords_NoPlayers);
		if (!TR_DidHit() && Swords_HasFloor(to))
		{
			TeleportEntity(scout, to, NULL_VECTOR, { 0.0, 0.0, 0.0 });
			LogMessage("Sword test: swing at yaw %.0f from %.0f %.0f %.0f, teams %d and %d, alive %d", g_flYaw, from[0], from[1], from[2], GetClientTeam(demo), GetClientTeam(scout), IsPlayerAlive(demo));
			g_flSwingUntil = GetGameTime() + 2.0;
			CreateTimer(1.9, Swords_AfterSwing, _, TIMER_FLAG_NO_MAPCHANGE);
			return Plugin_Handled;
		}
	}
	LogMessage("Sword test: no room for the Scout");
	return Plugin_Handled;
}

/** The Scout would stand there, not fall. */
static bool Swords_HasFloor(const float at[3])
{
	float under[3];
	under = at;
	under[2] -= 24.0;
	TR_TraceRayFilter(at, under, MASK_PLAYERSOLID, RayType_EndPoint, Swords_NoPlayers);
	return TR_DidHit();
}

/** Where both were, so a swing that hits nothing says why. */
public Action Swords_AfterSwing(Handle timer)
{
	int demo = Swords_Player(TFClass_DemoMan);
	int scout = Swords_Player(TFClass_Scout);
	float from[3], to[3], eyes[3];
	GetClientAbsOrigin(demo, from);
	GetClientAbsOrigin(scout, to);
	GetClientEyeAngles(demo, eyes);
	int weapon = GetEntPropEnt(demo, Prop_Send, "m_hActiveWeapon");
	LogMessage("Sword test: after the swing: Demoman at %.0f %.0f %.0f looks at yaw %.0f, next attack in %.1f, Scout at %.0f %.0f %.0f, alive %d, health %d, %.0f apart, round state %d",
		from[0], from[1], from[2], eyes[1], weapon == -1 ? -1.0 : GetEntPropFloat(weapon, Prop_Send, "m_flNextPrimaryAttack") - GetGameTime(),
		to[0], to[1], to[2], IsPlayerAlive(scout), GetClientHealth(scout), GetVectorDistance(from, to), GameRules_GetProp("m_iRoundState"));
	return Plugin_Stop;
}

public bool Swords_NoPlayers(int entity, int mask)
{
	return entity > MaxClients;
}

public Action OnPlayerRunCmd(int client, int &buttons, int &impulse, float vel[3], float angles[3], int &weapon)
{
	if (GetGameTime() >= g_flSwingUntil)
	{
		return Plugin_Continue;
	}
	vel[0] = 0.0; // neither walks away
	vel[1] = 0.0;
	if (TF2_GetPlayerClass(client) != TFClass_DemoMan)
	{
		return Plugin_Changed;
	}
	buttons |= IN_ATTACK;
	angles[0] = 0.0;
	angles[1] = g_flYaw;
	angles[2] = 0.0;
	TeleportEntity(client, NULL_VECTOR, angles, NULL_VECTOR);
	return Plugin_Changed;
}

public void Swords_OnHurt(Event event, const char[] name, bool dontBroadcast)
{
	int attacker = GetClientOfUserId(event.GetInt("attacker"));
	if (attacker < 1 || GetClientOfUserId(event.GetInt("userid")) == attacker || TF2_GetPlayerClass(attacker) != TFClass_DemoMan)
	{
		return;
	}
	char class[64] = "nothing";
	int weapon = GetEntPropEnt(attacker, Prop_Send, "m_hActiveWeapon");
	if (weapon != -1)
	{
		GetEntityClassname(weapon, class, sizeof(class));
	}
	LogMessage("Sword test: hit with %s for %d", class, event.GetInt("damageamount"));
}

public Action Swords_Die(int args)
{
	int client = Swords_Player(TFClass_DemoMan);
	ForcePlayerSuicide(client);
	CreateTimer(1.0, Swords_Respawn, GetClientUserId(client));
	return Plugin_Handled;
}

public Action Swords_Respawn(Handle timer, any userId)
{
	int client = GetClientOfUserId(userId);
	if (client != 0)
	{
		TF2_RespawnPlayer(client);
	}
	return Plugin_Stop;
}

public Action Swords_State(int args)
{
	int client = Swords_Player(TFClass_DemoMan);
	int weapon = GetPlayerWeaponSlot(client, 2);
	char class[64] = "nothing";
	int item = -1;
	float fire;
	if (weapon != -1)
	{
		GetEntityClassname(weapon, class, sizeof(class));
		item = GetEntProp(weapon, Prop_Send, "m_iItemDefinitionIndex");
		Address attribute = TF2Attrib_GetByDefIndex(weapon, FIRE_ATTRIBUTE);
		fire = attribute == Address_Null ? 0.0 : TF2Attrib_GetValue(attribute);
	}
	LogMessage("Sword test: state: %s %d, from the loadout %d, in the hands %d, fire %.0f, hands %.2f, alive %d", class, item,
		Loadout_Weapon(client, 2) != -1, weapon != -1 && GetEntPropEnt(client, Prop_Send, "m_hActiveWeapon") == weapon, fire,
		GetEntPropFloat(client, Prop_Send, "m_flHandScale"), IsPlayerAlive(client));
	return Plugin_Handled;
}
