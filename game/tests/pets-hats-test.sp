// The people of game/tests/pets-hats.sh (titantf/titan#1998): bots that the copies of the plugins built for that test take
// for players, and what stands on their pets and buildings. Never on a live server.
//
//   ph_join <1-9> <class number>   "Person <n>" comes in on RED
//   ph_die | ph_spawn | ph_leave <1-9>
//   ph_build <1-9>                 a dispenser of theirs that goes up to level 3
//   ph_wreck                       that dispenser loses all its health
//   ph_look                        one line with every pet, hat and effect of a hat on the map
//
// Lines: "PH loaded <map>", "PH Person <n> is in", "PH look ...". Hats are listed from the lowest to the highest one, each
// with how high its model stands above the pet, the attachment or the building.
#pragma semicolon 1
#pragma newdecls required

#include <sourcemod>
#include <sdktools>
#include <tf2>
#include <tf2_stocks>

#define EF_NODRAW 0x20
#define MOST      16

int g_Dispenser = INVALID_ENT_REFERENCE;

public Plugin myinfo =
{
	name = "Titan test: hats on pets",
	author = "Titan",
	description = "Brings in bots as players and counts the hats of their pets",
	version = "1.0.0",
	url = "https://titan.tf"
};

public void OnPluginStart()
{
	RegServerCmd("ph_join", Command_Join);
	RegServerCmd("ph_die", Command_Die);
	RegServerCmd("ph_spawn", Command_Spawn);
	RegServerCmd("ph_leave", Command_Leave);
	RegServerCmd("ph_build", Command_Build);
	RegServerCmd("ph_wreck", Command_Wreck);
	RegServerCmd("ph_look", Command_Look);
}

public void OnMapStart()
{
	char map[64];
	GetCurrentMap(map, sizeof(map));
	LogMessage("PH loaded %s", map);
}

int Person()
{
	char name[MAX_NAME_LENGTH], want[MAX_NAME_LENGTH];
	FormatEx(want, sizeof(want), "Person %d", GetCmdArgInt(1));
	for (int i = 1; i <= MaxClients; i++)
	{
		if (IsClientInGame(i) && GetClientName(i, name, sizeof(name)) && StrEqual(name, want))
		{
			return i;
		}
	}
	LogMessage("PH %s is not here", want);
	return 0;
}

Action Command_Join(int args)
{
	char name[MAX_NAME_LENGTH];
	FormatEx(name, sizeof(name), "Person %d", GetCmdArgInt(1));
	int bot = CreateFakeClient(name);
	if (bot < 1)
	{
		LogMessage("PH %s did not come in", name);
		return Plugin_Handled;
	}
	DataPack pack = new DataPack();
	pack.WriteCell(GetClientUserId(bot));
	pack.WriteCell(GetCmdArgInt(2));
	CreateTimer(1.0, Timer_Join, pack, TIMER_DATA_HNDL_CLOSE);
	return Plugin_Handled;
}

Action Timer_Join(Handle timer, DataPack pack)
{
	pack.Reset();
	int bot = GetClientOfUserId(pack.ReadCell());
	TFClassType role = view_as<TFClassType>(pack.ReadCell());
	if (bot < 1 || !IsClientInGame(bot))
	{
		LogMessage("PH a bot left before it joined a team");
		return Plugin_Stop;
	}
	ChangeClientTeam(bot, view_as<int>(TFTeam_Red));
	TF2_SetPlayerClass(bot, role);
	TF2_RespawnPlayer(bot);
	LogMessage("PH %N is in", bot);
	return Plugin_Stop;
}

Action Command_Die(int args)
{
	int client = Person();
	if (client > 0)
	{
		ForcePlayerSuicide(client);
		LogMessage("PH %N is %s", client, IsPlayerAlive(client) ? "still alive" : "dead");
	}
	return Plugin_Handled;
}

Action Command_Spawn(int args)
{
	int client = Person();
	if (client > 0)
	{
		TF2_RespawnPlayer(client);
	}
	return Plugin_Handled;
}

Action Command_Leave(int args)
{
	int client = Person();
	if (client > 0)
	{
		KickClient(client);
	}
	return Plugin_Handled;
}

Action Command_Build(int args)
{
	int client = Person();
	if (client < 1)
	{
		return Plugin_Handled;
	}
	float pos[3], angles[3];
	GetClientAbsOrigin(client, pos);
	pos[0] += 70.0;
	int building = CreateEntityByName("obj_dispenser");
	DispatchKeyValueVector(building, "origin", pos);
	DispatchKeyValueVector(building, "angles", angles);
	SetEntProp(building, Prop_Send, "m_iHighestUpgradeLevel", 3);
	SetEntProp(building, Prop_Send, "m_bBuilding", 1);
	DispatchSpawn(building);
	SetVariantInt(GetClientTeam(client));
	AcceptEntityInput(building, "SetTeam");
	ActivateEntity(building);
	SetEntPropEnt(building, Prop_Send, "m_hBuilder", client);
	g_Dispenser = EntIndexToEntRef(building);
	LogMessage("PH %N has a dispenser", client);
	return Plugin_Handled;
}

Action Command_Wreck(int args)
{
	int building = EntRefToEntIndex(g_Dispenser);
	if (building > MaxClients)
	{
		SetVariantInt(5000);
		AcceptEntityInput(building, "RemoveHealth");
	}
	return Plugin_Handled;
}

Action Command_Look(int args)
{
	int pets = 0, level = 0, building = EntRefToEntIndex(g_Dispenser);
	for (int entity = MaxClients + 1; entity < GetMaxEntities(); entity++)
	{
		pets += Named(entity, "tf2_pet") ? 1 : 0;
	}
	if (building > MaxClients)
	{
		level = GetEntProp(building, Prop_Send, "m_iUpgradeLevel");
	}
	char onPets[512], onBuildings[512];
	Hats("tf2_pet_hat", "tf2_pet", onPets, sizeof(onPets));
	Hats("titan_building_hat", "", onBuildings, sizeof(onBuildings));
	LogMessage("PH look: %d pets, %s; dispenser level %d, %s", pets, onPets, level, onBuildings);
	return Plugin_Handled;
}

bool Named(int entity, const char[] name)
{
	char its[64];
	return IsValidEntity(entity) && HasEntProp(entity, Prop_Data, "m_iName")
		&& GetEntPropString(entity, Prop_Data, "m_iName", its, sizeof(its)) > 0 && StrEqual(its, name);
}

/** "3 hats, 3 on it, 3 drawn [a 1.0, b 2.0, c 3.0], 1 effects [name on b]". `on`: what they stand on, "" = the dispenser. */
void Hats(const char[] name, const char[] on, char[] text, int maxlen)
{
	int hats[MOST], count = 0, placed = 0, drawn = 0, effects = 0;
	float high[MOST];
	for (int entity = MaxClients + 1; entity < GetMaxEntities() && count < MOST; entity++)
	{
		if (!Named(entity, name))
		{
			continue;
		}
		int parent = GetEntPropEnt(entity, Prop_Send, "moveparent");
		if (parent > MaxClients && (on[0] == '\0' ? parent == EntRefToEntIndex(g_Dispenser) : Named(parent, on)))
		{
			placed++;
		}
		drawn += (GetEntProp(entity, Prop_Send, "m_fEffects") & EF_NODRAW) == 0 ? 1 : 0;
		float origin[3];
		GetEntPropVector(entity, Prop_Send, "m_vecOrigin", origin);
		int at = count++;
		for (; at > 0 && high[at - 1] > origin[2]; at--)
		{
			high[at] = high[at - 1];
			hats[at] = hats[at - 1];
		}
		high[at] = origin[2];
		hats[at] = entity;
	}
	char list[256], shining[160], model[PLATFORM_MAX_PATH], system[64];
	for (int i = 0; i < count; i++)
	{
		Model(hats[i], model, sizeof(model));
		Format(list, sizeof(list), "%s%s%s %.1f", list, i == 0 ? "" : ", ", model, high[i]);
	}
	int effect = -1;
	while ((effect = FindEntityByClassname(effect, "info_particle_system")) != -1)
	{
		int parent = GetEntPropEnt(effect, Prop_Send, "moveparent");
		if (parent <= MaxClients || !Named(parent, name))
		{
			continue;
		}
		Model(parent, model, sizeof(model));
		GetEntPropString(effect, Prop_Data, "m_iszEffectName", system, sizeof(system));
		Format(shining, sizeof(shining), "%s%s%s on %s%s", shining, effects++ == 0 ? "" : ", ", system, model,
			GetEntProp(effect, Prop_Send, "m_bActive") != 0 ? "" : " (off)");
	}
	FormatEx(text, maxlen, "%d hats, %d on it, %d drawn [%s], %d effects [%s]", count, placed, drawn, list, effects, shining);
}

/** The file name of its model, without the folders and ".mdl". */
void Model(int entity, char[] name, int maxlen)
{
	char path[PLATFORM_MAX_PATH];
	GetEntPropString(entity, Prop_Data, "m_ModelName", path, sizeof(path));
	ReplaceString(path, sizeof(path), ".mdl", "");
	strcopy(name, maxlen, path[FindCharInString(path, '/', true) + 1]);
}
