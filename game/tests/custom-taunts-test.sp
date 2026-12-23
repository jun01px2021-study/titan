// Runs the custom taunts of titan-cosmetics on bots, for game/tests/custom-taunts.sh (titantf/titan#1696). Never on a
// live server. The taunts, the shop check and the dance are the plugin's own files; the rest of titan-cosmetics, the
// API and the skins are not here, and the test says who owns a taunt.
#pragma semicolon 1
#pragma newdecls required

#include <sourcemod>
#include <sdktools>
#include <sdkhooks>
#include <tf2>
#include <tf2_stocks>
#undef REQUIRE_PLUGIN
#include <titan/store>
#define REQUIRE_PLUGIN

#define CT_ITEM_TYPE "Taunt"
#define CT_MAX_TAUNTS 16

enum SkinMode { SkinMode_None = 0, SkinMode_BoneMerge, SkinMode_CustomModel, SkinMode_Golden, SkinMode_Ice }
SkinMode g_eSkinMode[MAXPLAYERS + 1];
bool g_bAttrib;
Handle g_hSDKEquipWearable;
Handle g_hSDKPlayTauntSceneFromItem;
char g_sClassKeys[10][] = { "", "scout", "sniper", "soldier", "demoman", "medic", "heavy", "pyro", "spy", "engineer" };
char g_sClassNames[10][] = { "", "Scout", "Sniper", "Soldier", "Demoman", "Medic", "Heavy", "Pyro", "Spy", "Engineer" };

/** Looks taken of the running taunt_look. */
int g_iLooks;

/** The test says so: the bots own every taunt. */
bool g_bOwned;

/** The Unusual effect of the bots' copies, and the effects the game sent out while a bot danced. */
int g_iEffect;
int g_iEffectsSent;

bool Cosmetics_IsHuman(int client) { return client > 0 && client <= MaxClients && IsClientInGame(client) && !IsClientSourceTV(client); }
void Cosmetics_Reply(int client, const char[] format, any ...)
{
	char buffer[254];
	VFormat(buffer, sizeof(buffer), format, 3);
	LogMessage("Taunt test: told %N: %s", client, buffer);
}
void SkinApply_Remove(int client) { g_eSkinMode[client] = SkinMode_None; }
void SkinApply_Refresh(int client, bool reroll) { g_eSkinMode[client] = reroll ? SkinMode_None : SkinMode_None; }
bool SkinApply_ForeignModel(int client)
{
	char model[PLATFORM_MAX_PATH];
	GetEntPropString(client, Prop_Send, "m_iszCustomModel", model, sizeof(model));
	return model[0] != '\0';
}
int SkinApply_GiveWearable(int client, int modelIndex)
{
	int wearable = CreateEntityByName("tf_wearable");
	SetEntProp(wearable, Prop_Send, "m_iItemDefinitionIndex", 30601);
	SetEntProp(wearable, Prop_Send, "m_bInitialized", 1);
	SetEntProp(wearable, Prop_Send, "m_iEntityQuality", 6);
	SetEntProp(wearable, Prop_Send, "m_iEntityLevel", 1);
	DispatchSpawn(wearable);
	SDKCall(g_hSDKEquipWearable, client, wearable);
	SetEntProp(wearable, Prop_Send, "m_bValidatedAttachedEntity", 1);
	SetEntProp(wearable, Prop_Send, "m_nModelIndexOverrides", modelIndex, _, 0);
	return wearable;
}
bool Titan_IsHidden(int client) { return TF2_IsPlayerInCondition(client, TFCond_Cloaked); }
void Titan_MenuTitle(Menu menu, const char[] title) { menu.SetTitle(title); }
void Pose_Menu(int client, int position) { LogMessage("Taunt test: poses %d %d", client, position); }
void TF2Attrib_SetByName(int client, const char[] name, float value) { LogMessage("Taunt test: %d %s %f", client, name, value); }

void TauntOwned_Reset(int client) { g_eSkinMode[client] = SkinMode_None; }
bool TauntOwned_Known(int client) { return Cosmetics_IsHuman(client); }
bool TauntOwned_Has(int client, int taunt) { return g_bOwned && client > 0 && taunt >= 0; }
int TauntOwned_Effect(int client, int taunt) { return TauntOwned_Has(client, taunt) ? g_iEffect : 0; }
void TauntOwned_Refresh(int client) { LogMessage("Taunt test: reads the taunts of %N again", client); }

// No bot has a TF2 loadout from titan.tf, so its taunt (taunt_loadout.sp) is never there.
Action TauntLoadout_Command(int client, const char[] command, int slot)
{
	LogMessage("Taunt test: %N types %s %d", client, command, slot);
	return Plugin_Continue;
}
bool TauntLoadout_Play(int client) { return client < 0; }
void TauntLoadout_AddToMenu(Menu menu, int client) { LogMessage("Taunt test: a menu of %d rows for %N", menu.ItemCount, client); }

#include "titan-cosmetics/taunt_data.sp"
#include "titan-cosmetics/custom_taunts_rows.sp"
#include "titan-cosmetics/taunt.sp"
#include "titan-cosmetics/custom_taunts_dance.sp"
#include "titan-cosmetics/custom_taunts.sp"

public Plugin myinfo = { name = "custom taunts test", author = "Titan", description = "", version = "1", url = "https://titan.tf" };

public void OnPluginStart()
{
	GameData conf = new GameData("tf2.titan");
	StartPrepSDKCall(SDKCall_Player);
	PrepSDKCall_SetFromConf(conf, SDKConf_Virtual, "CTFPlayer::EquipWearable");
	PrepSDKCall_AddParameter(SDKType_CBaseEntity, SDKPass_Pointer);
	g_hSDKEquipWearable = EndPrepSDKCall();
	StartPrepSDKCall(SDKCall_Player);
	PrepSDKCall_SetFromConf(conf, SDKConf_Signature, "CTFPlayer::PlayTauntSceneFromItem");
	PrepSDKCall_AddParameter(SDKType_PlainOldData, SDKPass_Plain);
	PrepSDKCall_SetReturnInfo(SDKType_Bool, SDKPass_Plain);
	g_hSDKPlayTauntSceneFromItem = EndPrepSDKCall();
	delete conf;
	Taunt_Init();
	CustomTaunts_Init();
	HookEvent("player_death", Event_Death);
	RegServerCmd("taunt_try", Command_Try);
	RegServerCmd("taunt_stock", Command_Stock);
	RegServerCmd("taunt_own", Command_Own);
	RegServerCmd("taunt_effect", Command_Effect);
	RegServerCmd("taunt_state", Command_State);
	AddTempEntHook("EffectDispatch", Effect_Sent);
	AddTempEntHook("TFParticleEffect", Particle_Sent);
	RegServerCmd("taunt_end", Command_End);
	RegServerCmd("taunt_kill", Command_Kill);
	RegServerCmd("taunt_look", Command_Look);
}

public void OnMapStart() { CustomTaunts_OnMapStart(); }
public void OnMapEnd() { Taunt_OnMapEnd(); }
public void OnPluginEnd() { CustomTaunts_StopAll(); }
public void OnClientDisconnect(int client) { CustomTaunts_OnDisconnect(client); }
public void TF2_OnConditionRemoved(int client, TFCond condition)
{
	if (condition == TFCond_Taunting)
	{
		TauntDance_Stop(client, true);
	}
}
public void Event_Death(Event event, const char[] name, bool dontBroadcast)
{
	TauntDance_Stop(GetClientOfUserId(event.GetInt("userid")), false);
}

/** The bot of the class in the command's first argument, on its feet. */
int Bot()
{
	char key[16];
	GetCmdArg(1, key, sizeof(key));
	for (int client = 1; client <= MaxClients; client++)
	{
		if (Cosmetics_IsHuman(client) && TF2_GetPlayerClass(client) == TF2_GetClass(key))
		{
			if (!IsPlayerAlive(client))
			{
				TF2_RespawnPlayer(client);
			}
			return client;
		}
	}
	LogMessage("Taunt test: no %s", key);
	return 0;
}

/** taunt_try scout sm_floss: as the player types it. */
public Action Command_Try(int args)
{
	char command[32];
	GetCmdArg(2, command, sizeof(command));
	int client = Bot();
	if (client)
	{
		FakeClientCommandEx(client, command);
	}
	return Plugin_Handled;
}

/** The game's own Kazotsky Kick, to compare with. */
public Action Command_Stock(int args)
{
	int client = Bot();
	if (client)
	{
		Taunt_Execute(client, CT_BASE_TAUNT);
	}
	return Plugin_Handled;
}

public Action Command_Own(int args)
{
	g_bOwned = GetCmdArgInt(1) != 0;
	return Plugin_Handled;
}

/** taunt_effect 3252: the bots' copies are Unusual with this effect; 0: they are not. */
public Action Command_Effect(int args)
{
	g_iEffect = GetCmdArgInt(1);
	return Plugin_Handled;
}

public Action Effect_Sent(const char[] name, const int[] players, int count, float delay)
{
	Effect_Log(TE_ReadNum("m_nHitBox"), TE_ReadNum("entindex"));
	return Plugin_Continue;
}

public Action Particle_Sent(const char[] name, const int[] players, int count, float delay)
{
	Effect_Log(TE_ReadNum("m_iParticleSystemIndex"), TE_ReadNum("entindex"));
	return Plugin_Continue;
}

/** One line for an effect the game puts on a dancing bot. */
void Effect_Log(int particle, int entity)
{
	if (entity < 1 || entity > MaxClients || !TauntDance_Active(entity))
	{
		return;
	}
	char system[128];
	ReadStringTable(FindStringTable("ParticleEffectNames"), particle, system, sizeof(system));
	LogMessage("Taunt test: effect %d on a dancer: %s", ++g_iEffectsSent, system);
}

public Action Command_End(int args)
{
	int client = Bot();
	if (client)
	{
		TF2_RemoveCondition(client, TFCond_Taunting);
	}
	return Plugin_Handled;
}

public Action Command_Kill(int args)
{
	int client = Bot();
	if (client)
	{
		ForcePlayerSuicide(client);
	}
	return Plugin_Handled;
}

/** taunt_state scout: what a client is told about the bot. */
public Action Command_State(int args)
{
	int client = Bot();
	if (!client)
	{
		return Plugin_Handled;
	}
	char model[PLATFORM_MAX_PATH], body[PLATFORM_MAX_PATH];
	GetEntPropString(client, Prop_Send, "m_iszCustomModel", model, sizeof(model));
	int bodies = 0, wearable = -1;
	while ((wearable = FindEntityByClassname(wearable, "tf_wearable")) != -1)
	{
		int index = GetEntProp(wearable, Prop_Send, "m_nModelIndexOverrides", _, 0);
		if (GetEntPropEnt(wearable, Prop_Send, "m_hOwnerEntity") == client && index > 0
			&& (GetEntProp(wearable, Prop_Data, "m_iEFlags") & 1) == 0)
		{
			ReadStringTable(FindStringTable("modelprecache"), index, body, sizeof(body));
			bodies += StrContains(body, "models/player/") == 0 ? 1 : 0;
		}
	}
	int weapon = GetEntPropEnt(client, Prop_Send, "m_hActiveWeapon");
	LogMessage("Taunt test: state: taunting %d, dancing %d, model \"%s\", class bodies %d, weapon drawn %d.",
		TF2_IsPlayerInCondition(client, TFCond_Taunting), TauntDance_Active(client), model, bodies,
		weapon > MaxClients && GetEntityRenderMode(weapon) != RENDER_NONE);
	return Plugin_Handled;
}

/** taunt_look scout name: 24 looks at the bot's hit boxes from the front, one each 0.15 s. */
public Action Command_Look(int args)
{
	int client = Bot();
	if (client)
	{
		char name[16];
		GetCmdArg(2, name, sizeof(name));
		DataPack pack;
		CreateDataTimer(0.15, Timer_Look, pack, TIMER_REPEAT);
		pack.WriteCell(client);
		pack.WriteString(name);
		g_iLooks = 0;
	}
	return Plugin_Handled;
}

#define LOOKS 24
#define LOOK_SIDE 12
#define LOOK_ROWS 23
#define LOOK_STEP 4.0

public Action Timer_Look(Handle timer, DataPack pack)
{
	pack.Reset();
	int client = pack.ReadCell();
	char name[16];
	pack.ReadString(name, sizeof(name));
	float origin[3], angles[3], front[3], right[3], start[3], end[3];
	GetClientAbsOrigin(client, origin);
	GetClientEyeAngles(client, angles);
	angles[0] = 0.0;
	GetAngleVectors(angles, front, right, NULL_VECTOR);
	char line[LOOK_SIDE * 2 + 2];
	for (int row = LOOK_ROWS - 1; row >= 0; row--)
	{
		for (int column = -LOOK_SIDE; column <= LOOK_SIDE; column++)
		{
			for (int axis = 0; axis < 3; axis++)
			{
				float side = origin[axis] + right[axis] * float(column) * LOOK_STEP + (axis == 2 ? float(row) * LOOK_STEP : 0.0);
				start[axis] = side + front[axis] * 100.0;
				end[axis] = side - front[axis] * 100.0;
			}
			Handle trace = TR_ClipRayToEntityEx(start, end, MASK_SHOT | CONTENTS_HITBOX, RayType_EndPoint, client);
			line[column + LOOK_SIDE] = TR_DidHit(trace) ? 'a' + TR_GetHitBoxIndex(trace) : '.';
			delete trace;
		}
		LogMessage("Taunt look: %s %d %s", name, g_iLooks, line);
	}
	if (++g_iLooks >= LOOKS)
	{
		LogMessage("Taunt test: looked at %s.", name);
		return Plugin_Stop;
	}
	return Plugin_Continue;
}
