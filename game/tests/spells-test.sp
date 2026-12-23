// Runs the Halloween spells of titan-consumables on bots, for game/tests/spells.sh (titantf/titan#1681). Never on a live
// server. The spells and the paint are the plugin's own files; the slots, the shop and the API are stand-ins that the
// test drives, and the bots get one made-up cosmetic, as they have no TF2 backpack.
#pragma semicolon 1
#pragma newdecls required

#include <sourcemod>
#include <sdktools>
#include <sdkhooks>
#include <tf2>
#include <tf2_stocks>
#include <tf2attributes>
#include <titan/spells>

#define SPELLS_REPLACE "replace"
#define TEST_HAT 30601
#define TEST_HAT_ID 4242
#define FIRE_SECONDS 3.0

bool g_bAttrib = true;
bool g_bApi = true;
Handle g_hEquip;

/** The use that waits for the shop's answer. */
bool g_bWaiting[MAXPLAYERS + 1];
/** The item function in the slot the test uses. */
char g_sSlot[48];
/** The answer of the API's `spells` section. */
char g_sSession[TITAN_SPELL_COUNT][48];
int g_iSession;
bool g_bHat[MAXPLAYERS + 1];
bool g_bRoom = true;
/** TF2's Halloween holiday. A real full moon turns it on by itself, so the test turns it off here, not with the cvar. */
bool g_bHoliday = true;
float g_flFireUntil[MAXPLAYERS + 1];
int g_iBlasts;
int g_iPumpkins;

bool Cons_IsHuman(int client) { return client > 0 && client <= MaxClients && IsClientInGame(client) && !IsClientSourceTV(client); }
void Cons_Log(int client, const char[] fn, const char[] what) { LogMessage("Spell test: log %d %s %s", client, fn, what); }
void Cons_Refuse(int client, const char[] fn, bool fault, const char[] reason, const char[] format, any ...)
{
	char text[254];
	VFormat(text, sizeof(text), format, 6);
	LogMessage("Spell test: refuse %d %s fault=%d reason=%s: %s", client, fn, fault, reason, text);
}
bool Slots_IsWaiting(int client) { return g_bWaiting[client]; }
bool Slots_StillUsable(int client, int slot, const char[] fn) { return Cons_IsHuman(client) && slot == 0 && StrEqual(fn, g_sSlot); }
void Slots_Emit(int client, int slot, int target, const char[] choice = "")
{
	g_bWaiting[client] = true;
	LogMessage("Spell test: sent %s slot=%d target=%d choice=%s.", g_sSlot, slot, target, choice);
}
bool Warp_InSpawnRoom(int client) { return g_bRoom && IsPlayerAlive(client); }
void Titan_MenuTitle(Menu menu, const char[] format, any ...)
{
	char text[254];
	VFormat(text, sizeof(text), format, 3);
	ReplaceString(text, sizeof(text), "\n", " ");
	menu.SetTitle(text);
	LogMessage("Spell test: asked: %s", text);
}
void Titan_PrintPlain(int client, const char[] format, any ...)
{
	char text[254];
	VFormat(text, sizeof(text), format, 3);
	LogMessage("Spell test: told %d: %s", client, text);
}
void Titan_PrintToChat(int client, const char[] format, any ...)
{
	char text[254];
	VFormat(text, sizeof(text), format, 3);
	LogMessage("Spell test: told %d: %s", client, text);
}
bool TitanAPI_IsOnline() { return true; }
bool TitanAPI_GetInt(int client, const char[] path, int &value)
{
	value = g_iSession;
	return client > 0 && StrEqual(path, "spells.items.length");
}
bool TitanAPI_GetString(int client, const char[] path, char[] buffer, int maxlen)
{
	int index = StringToInt(path[strlen("spells.items.")]);
	strcopy(buffer, maxlen, index < g_iSession ? g_sSession[index] : "");
	return client > 0 && index < g_iSession;
}
void TitanAPI_RefreshPlayer(int client, const char[] sections) { LogMessage("Spell test: refresh %d %s", client, sections); }

#include "titan-consumables/spells_paint.sp"
#include "titan-consumables/spells.sp"

public Plugin myinfo = { name = "spells test", author = "Titan", description = "", version = "1", url = "https://titan.tf" };

public APLRes AskPluginLoad2(Handle self, bool late, char[] error, int length)
{
	MarkNativeAsOptional("TF2Econ_GetItemDefinitionString");
	return APLRes_Success;
}

public void OnPluginStart()
{
	GameData conf = new GameData("tf2.titan");
	StartPrepSDKCall(SDKCall_Player);
	PrepSDKCall_SetFromConf(conf, SDKConf_Virtual, "CTFPlayer::EquipWearable");
	PrepSDKCall_AddParameter(SDKType_CBaseEntity, SDKPass_Pointer);
	g_hEquip = EndPrepSDKCall();
	delete conf;
	Spells_Init();
	HookEvent("post_inventory_application", Event_Inventory);
	AddTempEntHook("TFExplosion", Temp_Explosion);
	AddTempEntHook("TFParticleEffect", Temp_Particle);
	RegServerCmd("sp_use", Command_Use);
	RegServerCmd("sp_replace", Command_Replace);
	RegServerCmd("sp_answer", Command_Answer);
	RegServerCmd("sp_session", Command_Session);
	RegServerCmd("sp_state", Command_State);
	RegServerCmd("sp_fire", Command_Fire);
	RegServerCmd("sp_sentry", Command_Sentry);
	RegServerCmd("sp_kill", Command_Kill);
	RegServerCmd("sp_die", Command_Die);
	RegServerCmd("sp_hat", Command_Hat);
	RegServerCmd("sp_room", Command_Room);
	RegServerCmd("sp_holiday", Command_Holiday);
}

public void OnConfigsExecuted()
{
	LogMessage("Spell test: ready, player attributes sent to clients: %d", FindSendPropInfo("CTFPlayer", "m_AttributeList") > 0);
}

public void OnClientDisconnect(int client)
{
	Spells_ResetClient(client);
	g_bWaiting[client] = false;
	g_bHat[client] = false;
	g_flFireUntil[client] = 0.0;
}

public void Event_Inventory(Event event, const char[] name, bool dontBroadcast)
{
	int client = GetClientOfUserId(event.GetInt("userid"));
	if (!Cons_IsHuman(client))
	{
		return;
	}
	if (g_bHat[client] && Hat(client) == -1)
	{
		GiveHat(client);
	}
	Spells_OnInventory(client);
}

/** The RED bot of the class in the command's first argument, on its feet. */
int Bot()
{
	char key[16];
	GetCmdArg(1, key, sizeof(key));
	return Find(TF2_GetClass(key), 2);
}

int Find(TFClassType class, int team)
{
	for (int client = 1; client <= MaxClients; client++)
	{
		if (Cons_IsHuman(client) && GetClientTeam(client) == team && TF2_GetPlayerClass(client) == class)
		{
			if (!IsPlayerAlive(client))
			{
				TF2_RespawnPlayer(client);
			}
			return client;
		}
	}
	LogMessage("Spell test: no bot of class %d in team %d", class, team);
	return 0;
}

/** sp_use soldier Item_Spell...: as a press of the slot's key. */
public Action Command_Use(int args)
{
	int client = Bot();
	GetCmdArg(2, g_sSlot, sizeof(g_sSlot));
	int spell = TitanSpell_Index(g_sSlot);
	if (client && spell != -1 && Spells_CheckUsable(client, spell))
	{
		Spells_Use(client, 0, spell);
	}
	return Plugin_Handled;
}

/** sp_replace soldier Item_Spell...: "Replace it" in the question, which no bot gets to see. */
public Action Command_Replace(int args)
{
	int client = Bot();
	GetCmdArg(2, g_sSlot, sizeof(g_sSlot));
	char info[16];
	FormatEx(info, sizeof(info), "0|%d", TitanSpell_Index(g_sSlot));
	Menu menu = new Menu(Spells_MenuHandler);
	menu.AddItem(info, "Replace it");
	if (client)
	{
		Spells_MenuHandler(menu, MenuAction_Select, client, 0);
	}
	delete menu;
	return Plugin_Handled;
}

/** sp_answer soldier ok, or sp_answer soldier CODE: what the shop says to the use. */
public Action Command_Answer(int args)
{
	int client = Bot();
	char code[32];
	GetCmdArg(2, code, sizeof(code));
	g_bWaiting[client] = false;
	if (client && StrEqual(code, "ok"))
	{
		Spells_Apply(client, TitanSpell_Index(g_sSlot));
	}
	else if (client)
	{
		Spells_OnRefused(client, g_sSlot, code);
	}
	return Plugin_Handled;
}

/** sp_session soldier [Item_Spell...]: the API's list of what is on, as after a map change. */
public Action Command_Session(int args)
{
	int client = Bot();
	g_iSession = 0;
	for (int i = 2; i <= args && g_iSession < TITAN_SPELL_COUNT; i++)
	{
		GetCmdArg(i, g_sSession[g_iSession++], sizeof(g_sSession[]));
	}
	Spells_Load(client);
	return Plugin_Handled;
}

void Value(int entity, int attribute, char[] out, int maxlen)
{
	char name[64];
	TitanSpell_AttributeName(attribute, name, sizeof(name));
	Address found = entity > 0 ? TF2Attrib_GetByName(entity, name) : Address_Null;
	strcopy(out, maxlen, "-");
	if (found != Address_Null)
	{
		FormatEx(out, maxlen, "%.0f", TF2Attrib_GetValue(found));
	}
}

/** sp_state soldier: the attributes as the game has them. */
public Action Command_State(int args)
{
	int client = Bot();
	if (!client)
	{
		return Plugin_Handled;
	}
	char values[TITAN_SPELL_ATTRIBUTES][16];
	for (int i = 0; i < TITAN_SPELL_ATTRIBUTES; i++)
	{
		Value(i == TitanSpell_Paint ? Hat(client) : client, i, values[i], sizeof(values[]));
	}
	int weapon = GetPlayerWeaponSlot(client, 0);
	bool green = weapon > MaxClients && HasEntProp(weapon, Prop_Send, "m_bHasHalloweenSpell") && GetEntProp(weapon, Prop_Send, "m_bHasHalloweenSpell");
	LogMessage("Spell test: state: paint %s, feet %s, voice %s, pumpkins %s, flames %s, ghosts %s, green %d.", values[TitanSpell_Paint],
		values[TitanSpell_Footprints], values[TitanSpell_Voice], values[TitanSpell_Pumpkins], values[TitanSpell_Flames],
		values[TitanSpell_Ghosts], green);
	return Plugin_Handled;
}

/** The test's cosmetic on the player, -1 when it is not on. */
int Hat(int client)
{
	int entity = -1;
	while ((entity = FindEntityByClassname(entity, "tf_wearable")) != -1)
	{
		if (GetEntPropEnt(entity, Prop_Send, "m_hOwnerEntity") == client && GetEntProp(entity, Prop_Send, "m_iItemIDLow") == TEST_HAT_ID)
		{
			return entity;
		}
	}
	return -1;
}

void GiveHat(int client)
{
	int hat = CreateEntityByName("tf_wearable");
	SetEntProp(hat, Prop_Send, "m_iItemDefinitionIndex", TEST_HAT);
	SetEntProp(hat, Prop_Send, "m_bInitialized", 1);
	SetEntProp(hat, Prop_Send, "m_iEntityQuality", 6);
	SetEntProp(hat, Prop_Send, "m_iEntityLevel", 1);
	DispatchSpawn(hat);
	SDKCall(g_hEquip, client, hat);
	SetEntProp(hat, Prop_Send, "m_bValidatedAttachedEntity", 1);
	SetEntProp(hat, Prop_Send, "m_iItemIDLow", TEST_HAT_ID);
}

/** sp_hat scout: the bot wears a cosmetic from now on, also after each resupply. */
public Action Command_Hat(int args)
{
	int client = Bot();
	if (client)
	{
		g_bHat[client] = true;
		TF2_RegeneratePlayer(client);
	}
	return Plugin_Handled;
}

public Action Command_Room(int args)
{
	g_bRoom = GetCmdArgInt(1) != 0;
	return Plugin_Handled;
}

public Action Command_Holiday(int args)
{
	g_bHoliday = GetCmdArgInt(1) != 0;
	return Plugin_Handled;
}

public Action TF2_OnIsHolidayActive(TFHoliday holiday, bool &result)
{
	if (g_bHoliday)
	{
		return Plugin_Continue;
	}
	result = false;
	return Plugin_Changed;
}

public Action Command_Die(int args)
{
	int client = Bot();
	if (client)
	{
		SetEntProp(client, Prop_Data, "m_takedamage", 2);
		ForcePlayerSuicide(client);
	}
	return Plugin_Handled;
}

/** sp_kill soldier: the bot kills the BLU Scout with its weapon. */
public Action Command_Kill(int args)
{
	int client = Bot();
	int victim = Find(TFClass_Scout, 3);
	if (client && victim)
	{
		TF2_RemoveCondition(victim, TFCond_Ubercharged);
		SetEntProp(victim, Prop_Data, "m_takedamage", 2);
		int weapon = GetEntPropEnt(client, Prop_Send, "m_hActiveWeapon");
		SDKHooks_TakeDamage(victim, client, client, 1000.0, DMG_BULLET, weapon);
		LogMessage("Spell test: killed: alive %d", IsPlayerAlive(victim));
	}
	return Plugin_Handled;
}

/** sp_fire soldier: shoots at the floor for a while, then says which explosions the clients were told of. */
public Action Command_Fire(int args)
{
	int client = Bot();
	if (client)
	{
		SetEntProp(client, Prop_Data, "m_takedamage", 0);
		int weapon = GetPlayerWeaponSlot(client, 0);
		SetEntPropEnt(client, Prop_Send, "m_hActiveWeapon", weapon);
		g_flFireUntil[client] = GetGameTime() + FIRE_SECONDS;
		CountBlasts(FIRE_SECONDS + 3.0); // a grenade lies for 2.3 seconds
	}
	return Plugin_Handled;
}

/** sp_sentry engineer: a rocket of the bot's own sentry gun hits the floor. */
public Action Command_Sentry(int args)
{
	int client = Bot();
	if (!client)
	{
		return Plugin_Handled;
	}
	float at[3];
	GetClientAbsOrigin(client, at);
	int sentry = CreateEntityByName("obj_sentrygun");
	DispatchKeyValueVector(sentry, "origin", at);
	SetEntProp(sentry, Prop_Send, "m_iTeamNum", GetClientTeam(client));
	DispatchSpawn(sentry);
	SetEntPropEnt(sentry, Prop_Send, "m_hBuilder", client);
	at[2] += 60.0;
	int rocket = CreateEntityByName("tf_projectile_sentryrocket");
	SetEntPropEnt(rocket, Prop_Send, "m_hOwnerEntity", sentry);
	SetEntProp(rocket, Prop_Send, "m_iTeamNum", GetClientTeam(client));
	DispatchSpawn(rocket);
	at[0] += 60.0;
	TeleportEntity(rocket, at, { 90.0, 0.0, 0.0 }, { 0.0, 0.0, -1100.0 });
	CreateTimer(2.0, Timer_RemoveSentry, EntIndexToEntRef(sentry));
	CountBlasts(1.0);
	return Plugin_Handled;
}

public Action Timer_RemoveSentry(Handle timer, int ref)
{
	if (EntRefToEntIndex(ref) != INVALID_ENT_REFERENCE)
	{
		RemoveEntity(ref);
	}
	return Plugin_Stop;
}

void CountBlasts(float seconds)
{
	g_iBlasts = 0;
	g_iPumpkins = 0;
	CreateTimer(seconds, Timer_Blasts);
}

public Action Timer_Blasts(Handle timer)
{
	LogMessage("Spell test: explosions: %s, pumpkins: %s.", g_iBlasts > 0 ? "some" : "none",
		g_iPumpkins == 0 ? "none" : g_iPumpkins == g_iBlasts ? "all" : "some");
	return Plugin_Stop;
}

void EffectName(const char[] prop, char[] out, int maxlen)
{
	int index = TE_ReadNum(prop);
	out[0] = '\0';
	if (index > 0 && index < 65535)
	{
		ReadStringTable(FindStringTable("ParticleEffectNames"), index, out, maxlen);
	}
}

public Action Temp_Explosion(const char[] name, const int[] players, int count, float delay)
{
	char effect[64];
	EffectName("m_iCustomParticleIndex", effect, sizeof(effect));
	g_iBlasts++;
	g_iPumpkins += StrEqual(effect, "halloween_explosion") ? 1 : 0;
	return Plugin_Continue;
}

public Action Temp_Particle(const char[] name, const int[] players, int count, float delay)
{
	char effect[64];
	EffectName("m_iParticleSystemIndex", effect, sizeof(effect));
	if (StrContains(effect, "halloween_player_death") == 0)
	{
		LogMessage("Spell test: ghost %s.", effect);
	}
	return Plugin_Continue;
}

/** Bots stand still; one that has to fire shoots at the floor. */
public Action OnPlayerRunCmd(int client, int &buttons, int &impulse, float vel[3], float angles[3], int &weapon)
{
	buttons = 0;
	impulse = 0;
	weapon = 0;
	vel[0] = 0.0;
	vel[1] = 0.0;
	vel[2] = 0.0;
	if (IsPlayerAlive(client) && GetGameTime() < g_flFireUntil[client])
	{
		angles[0] = 80.0;
		TeleportEntity(client, NULL_VECTOR, angles, NULL_VECTOR); // a bot shoots where its own head looks
		buttons = IN_ATTACK;
	}
	return Plugin_Changed;
}
