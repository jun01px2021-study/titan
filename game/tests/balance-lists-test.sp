// Test plugin of game/tests/balance-lists.sh (titantf/titan#1706): three bots on RED whose weapons are read after the
// Balance Workshop's lists are in. Never on a live server.
//
//   bal_bots                       a Scout, a Soldier and a Sniper join RED
//   bal_out                        they leave
//   bal_show <bot> <slot> <attribute>  the bot (0 Scout, 1 Soldier) spawns again; the value its weapon has then
//   bal_gun <class> <item>         the Sniper spawns again and gets this weapon; the item it has a second later
//
// Lines: "BAL loaded <map>", "BAL bots in", "BAL Test Scout item 0: damage bonus 1.25", "BAL Test Sniper got 56, has 14".
#pragma semicolon 1
#pragma newdecls required

#include <sourcemod>
#include <sdktools>
#include <tf2>
#include <tf2_stocks>
#include <tf2attributes>

#define BOTS   3
#define SNIPER 2

char g_sNames[BOTS][] = { "Test Scout", "Test Soldier", "Test Sniper" };
TFClassType g_Classes[BOTS] = { TFClass_Scout, TFClass_Soldier, TFClass_Sniper };
int g_iBots[BOTS];

int g_iShowBot;
int g_iShowSlot;
char g_sShow[64];

char g_sGun[64]; // empty: the Sniper keeps its own
int g_iGun;

public Plugin myinfo =
{
	name = "Titan test: weapon lists",
	author = "Titan",
	description = "Reads the weapons of three bots",
	version = "1.0.0",
	url = "https://titan.tf"
};

public void OnPluginStart()
{
	RegServerCmd("bal_bots", Command_Bots);
	RegServerCmd("bal_out", Command_Out);
	RegServerCmd("bal_show", Command_Show);
	RegServerCmd("bal_gun", Command_Gun);
	HookEvent("post_inventory_application", Event_Inventory);
}

public void OnMapStart()
{
	char map[PLATFORM_MAX_PATH];
	GetCurrentMap(map, sizeof(map));
	for (int i = 0; i < BOTS; i++)
	{
		g_iBots[i] = 0;
	}
	g_sGun[0] = '\0';
	LogMessage("BAL loaded %s", map);
}

Action Command_Bots(int args)
{
	for (int i = 0; i < BOTS; i++)
	{
		g_iBots[i] = CreateFakeClient(g_sNames[i]);
	}
	CreateTimer(3.0, Timer_Join, _, TIMER_FLAG_NO_MAPCHANGE);
	return Plugin_Handled;
}

Action Timer_Join(Handle timer)
{
	for (int i = 0; i < BOTS; i++)
	{
		if (g_iBots[i] > 0)
		{
			ChangeClientTeam(g_iBots[i], 2);
			TF2_SetPlayerClass(g_iBots[i], g_Classes[i]);
			TF2_RespawnPlayer(g_iBots[i]);
		}
	}
	LogMessage("BAL bots in");
	return Plugin_Stop;
}

Action Command_Out(int args)
{
	for (int client = 1; client <= MaxClients; client++)
	{
		if (IsClientConnected(client) && IsFakeClient(client))
		{
			KickClient(client);
		}
	}
	return Plugin_Handled;
}

Action Command_Show(int args)
{
	char value[8];
	GetCmdArg(1, value, sizeof(value));
	g_iShowBot = StringToInt(value) == 1 ? 1 : 0;
	GetCmdArg(2, value, sizeof(value));
	g_iShowSlot = StringToInt(value);
	GetCmdArg(3, g_sShow, sizeof(g_sShow));
	// A respawn keeps a weapon the bot already has, with the values it was given back then.
	TF2_RemoveAllWeapons(g_iBots[g_iShowBot]);
	TF2_RespawnPlayer(g_iBots[g_iShowBot]);
	CreateTimer(1.0, Timer_Show, _, TIMER_FLAG_NO_MAPCHANGE);
	return Plugin_Handled;
}

Action Timer_Show(Handle timer)
{
	int weapon = GetPlayerWeaponSlot(g_iBots[g_iShowBot], g_iShowSlot);
	if (weapon == -1)
	{
		LogMessage("BAL %s has no weapon in slot %d", g_sNames[g_iShowBot], g_iShowSlot);
		return Plugin_Stop;
	}
	int item = GetEntProp(weapon, Prop_Send, "m_iItemDefinitionIndex");
	Address attribute = TF2Attrib_GetByName(weapon, g_sShow);
	if (attribute == Address_Null)
	{
		LogMessage("BAL %s item %d: no %s", g_sNames[g_iShowBot], item, g_sShow);
		return Plugin_Stop;
	}
	// 8.57 is kept as 8.5699997, and %.2f cuts instead of rounding.
	LogMessage("BAL %s item %d: %s %.2f", g_sNames[g_iShowBot], item, g_sShow, TF2Attrib_GetValue(attribute) + 0.001);
	return Plugin_Stop;
}

Action Command_Gun(int args)
{
	char value[12];
	GetCmdArg(1, g_sGun, sizeof(g_sGun));
	GetCmdArg(2, value, sizeof(value));
	g_iGun = StringToInt(value);
	TF2_RespawnPlayer(g_iBots[SNIPER]);
	CreateTimer(1.0, Timer_Gun, _, TIMER_FLAG_NO_MAPCHANGE);
	return Plugin_Handled;
}

/** The weapon is there before ma-weapon-bans looks, 0.1 seconds after this event. */
public void Event_Inventory(Event event, const char[] name, bool dontBroadcast)
{
	int client = GetClientOfUserId(event.GetInt("userid"));
	if (client > 0 && client == g_iBots[SNIPER] && g_sGun[0] != '\0')
	{
		RequestFrame(Frame_Give, client);
	}
}

void Frame_Give(int client)
{
	if (!IsClientInGame(client) || !IsPlayerAlive(client))
	{
		return;
	}
	int weapon = CreateEntityByName(g_sGun);
	if (weapon == -1)
	{
		LogMessage("BAL there is no %s", g_sGun);
		return;
	}
	TF2_RemoveWeaponSlot(client, 0);
	SetEntProp(weapon, Prop_Send, "m_iItemDefinitionIndex", g_iGun);
	SetEntProp(weapon, Prop_Send, "m_bInitialized", 1);
	SetEntProp(weapon, Prop_Send, "m_iEntityLevel", 1);
	SetEntProp(weapon, Prop_Send, "m_iEntityQuality", 6);
	DispatchSpawn(weapon);
	EquipPlayerWeapon(client, weapon);
}

Action Timer_Gun(Handle timer)
{
	int weapon = GetPlayerWeaponSlot(g_iBots[SNIPER], 0);
	LogMessage("BAL %s got %d, has %d", g_sNames[SNIPER], g_iGun,
		weapon == -1 ? -1 : GetEntProp(weapon, Prop_Send, "m_iItemDefinitionIndex"));
	g_sGun[0] = '\0';
	return Plugin_Stop;
}
