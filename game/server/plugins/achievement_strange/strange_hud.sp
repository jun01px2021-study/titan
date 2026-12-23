// The strange display (titantf/titan#1754): while a player holds a strange weapon, a block on the left of
// the screen shows its rank, name and count, this session's count, the next rank and the strange parts.
// Idle server only. It reads the counts Steam gave the server (tf2attributes) and never writes one.
// A kill shows at once; Steam's own count follows some seconds later and then wins (strange_pure.sp).
// `!strangehud` turns it off and on, kept on the account (setting strangeHud).

#include "strange_pure.sp"

#define STRANGE_SETTING "strangeHud"
#define STRANGE_X       0.03 // under the level HUD, above the chat
#define STRANGE_Y       0.2
#define STRANGE_LOOK    0.25 // seconds between two looks at the weapon in hand
#define STRANGE_REDRAW  1.0  // seconds between two drawings of the same weapon
#define STRANGE_HOLD    1.5

// Attributes of an item: the count and what it counts, for the weapon and for each strange part.
#define ATTR_COUNT 214
#define ATTR_TYPE  292
static const int s_iPartCounts[] = { 379, 381, 383 };
static const int s_iPartTypes[] = { 380, 382, 384 };

static Handle s_hSync;
static Handle s_hTimer;
static StringMap s_Items[MAXPLAYERS + 1]; // item id -> StrangeItem, kept until the player leaves the server
static int s_iUser[MAXPLAYERS + 1];
static bool s_bHidden[MAXPLAYERS + 1];
static bool s_bDrawn[MAXPLAYERS + 1];
static int s_iWeapon[MAXPLAYERS + 1];     // reference of the weapon drawn last
static float s_fDrawn[MAXPLAYERS + 1];
static bool s_bSeen;                      // logged once: a strange weapon was read
static bool s_bFollowed;                  // logged once: Steam's count went up while we watched

void StrangeHud_Init()
{
	s_hSync = CreateHudSynchronizer();
	RegConsoleCmd("sm_strangehud", Command_StrangeHud, "Shows or hides the rank and kills of your strange weapon.");
	HookEvent("player_death", Event_StrangeKill);
	for (int i = 1; i <= MaxClients; i++)
	{
		if (IsClientInGame(i))
		{
			StrangeHud_Join(i);
		}
	}
}

/** The idle server's configs ran: start looking, and say in the log whether the counts can be read. */
void StrangeHud_Start()
{
	if (!StrangeHud_CanRead())
	{
		LogMessage("Strange display: off, tf2attributes is not loaded");
		return;
	}
	LogMessage("Strange display: on, tf2attributes is loaded (%d weapons, %d counters)",
		sizeof(g_iStrangeWeaponIds), sizeof(g_iStrangeTypeIds));
	if (s_hTimer == null)
	{
		s_hTimer = CreateTimer(STRANGE_LOOK, Timer_StrangeHud, _, TIMER_REPEAT);
	}
}

static bool StrangeHud_CanRead()
{
	return GetFeatureStatus(FeatureType_Native, "TF2Attrib_GetSOCAttribs") == FeatureStatus_Available
		&& TF2Attrib_IsReady();
}

/** Also at a map change: the same player keeps the counts of this session. */
void StrangeHud_Join(int client)
{
	int user = GetClientUserId(client);
	if (s_iUser[client] != user)
	{
		s_iUser[client] = user;
		delete s_Items[client];
	}
	s_bDrawn[client] = false;
	s_iWeapon[client] = 0;
	s_fDrawn[client] = 0.0;
	StrangeHud_ReadSetting(client);
}

/** Shown until the account says otherwise. */
static bool StrangeHud_ReadSetting(int client)
{
	int on;
	bool known = GetFeatureStatus(FeatureType_Native, "TitanAPI_GetSetting") == FeatureStatus_Available
		&& TitanAPI_GetSetting(client, STRANGE_SETTING, on);
	s_bHidden[client] = known && on == 0;
	return known;
}

public void TitanAPI_OnPlayerLoaded(int client, bool fromCache)
{
	StrangeHud_ReadSetting(client);
}

public void TitanAPI_OnPlayerSectionUpdated(int client, const char[] section)
{
	StrangeHud_ReadSetting(client);
}

public Action Command_StrangeHud(int client, int args)
{
	if (client == 0 || !IsIdleServer())
	{
		ReplyToCommand(client, "%sThe strange display is for players on the Idle server.", TITAN_TAG_PLAIN);
		return Plugin_Handled;
	}
	if (!StrangeHud_ReadSetting(client))
	{
		PrintToChat(client, PREFIX ... "Your settings are still loading. Try again in a moment.");
		return Plugin_Handled;
	}
	s_bHidden[client] = !s_bHidden[client];
	TitanAPI_SetSetting(client, STRANGE_SETTING, s_bHidden[client] ? 0 : 1);
	PrintToChat(client, PREFIX ... "%s", s_bHidden[client]
		? "The strange display is off. Turn it on again with !strangehud."
		: "The strange display is on: hold a strange weapon to see its rank and kills.");
	return Plugin_Handled;
}

public Action Timer_StrangeHud(Handle timer)
{
	if (!IsIdleServer() || !StrangeHud_CanRead())
	{
		s_hTimer = null;
		return Plugin_Stop;
	}
	float now = GetEngineTime();
	for (int i = 1; i <= MaxClients; i++)
	{
		if (IsClientInGame(i) && !IsFakeClient(i))
		{
			StrangeHud_Look(i, now);
		}
	}
	return Plugin_Continue;
}

/** Draws after a switch, after a kill (StrangeHud_Redraw) and once a second. */
static void StrangeHud_Look(int client, float now)
{
	int weapon = s_bHidden[client] || !IsPlayerAlive(client) ? -1 : GetEntPropEnt(client, Prop_Send, "m_hActiveWeapon");
	int ref = weapon > MaxClients ? EntIndexToEntRef(weapon) : 0;
	if (ref == s_iWeapon[client] && now - s_fDrawn[client] < STRANGE_REDRAW)
	{
		return;
	}
	s_iWeapon[client] = ref;
	s_fDrawn[client] = now;
	if (ref != 0 && StrangeHud_Draw(client, weapon, now))
	{
		s_bDrawn[client] = true;
	}
	else if (s_bDrawn[client])
	{
		s_bDrawn[client] = false;
		ClearSyncHud(client, s_hSync);
	}
}

static bool StrangeHud_Draw(int client, int weapon, float now)
{
	StrangeItem item;
	char key[16];
	int type;
	int partTypes[STRANGE_PARTS], partCounts[STRANGE_PARTS];
	int parts = StrangeHud_Read(client, weapon, now, item, key, sizeof(key), type, partTypes, partCounts);
	if (parts == -1)
	{
		return false;
	}
	char text[STRANGE_TEXT];
	Strange_Text(GetEntProp(weapon, Prop_Send, "m_iItemDefinitionIndex"), type, item, partTypes, partCounts, parts, text, sizeof(text));
	SetHudTextParams(STRANGE_X, STRANGE_Y, STRANGE_HOLD, 207, 106, 50, 255, 0, 0.0, 0.0, 0.0);
	ShowSyncHudText(client, s_hSync, "%s", text);
	return true;
}

/**
 * The weapon's counts from its Steam item, and what this session knows of it. Returns the number of
 * strange parts, or -1 when the weapon is not strange (or its item has not arrived yet).
 */
static int StrangeHud_Read(int client, int weapon, float now, StrangeItem item, char[] key, int maxlen, int &type,
	int partTypes[STRANGE_PARTS], int partCounts[STRANGE_PARTS])
{
	if (!HasEntProp(weapon, Prop_Send, "m_iItemIDLow") || !HasEntProp(weapon, Prop_Send, "m_iItemDefinitionIndex"))
	{
		return -1;
	}
	int ids[16];
	float values[16];
	int count = TF2Attrib_GetSOCAttribs(weapon, ids, values);
	if (count > sizeof(ids))
	{
		count = sizeof(ids);
	}
	int own = StrangeHud_Find(ids, count, ATTR_COUNT);
	if (own == -1)
	{
		return -1;
	}
	// Counts are kept as whole numbers in the attribute's four bytes, types as floats.
	int steam = view_as<int>(values[own]);
	int at = StrangeHud_Find(ids, count, ATTR_TYPE);
	type = at == -1 ? Strange_WeaponType(GetEntProp(weapon, Prop_Send, "m_iItemDefinitionIndex")) : RoundToNearest(values[at]);

	int parts = 0;
	for (int i = 0; i < STRANGE_PARTS; i++)
	{
		int partCount = StrangeHud_Find(ids, count, s_iPartCounts[i]);
		int partType = StrangeHud_Find(ids, count, s_iPartTypes[i]);
		if (partCount != -1 && partType != -1)
		{
			partTypes[parts] = RoundToNearest(values[partType]);
			partCounts[parts++] = view_as<int>(values[partCount]);
		}
	}

	IntToString(GetEntProp(weapon, Prop_Send, "m_iItemIDLow"), key, maxlen);
	if (s_Items[client] == null)
	{
		s_Items[client] = new StringMap();
	}
	if (s_Items[client].GetArray(key, item, sizeof(item)))
	{
		int before = item.steam, shown = item.shown;
		Strange_Read(item, steam, now);
		if (steam > before && !s_bFollowed)
		{
			s_bFollowed = true;
			LogMessage("Strange display: Steam's count followed for the first time (%d to %d, the display had %d)", before, steam, shown);
		}
	}
	else
	{
		Strange_Start(item, steam);
	}
	s_Items[client].SetArray(key, item, sizeof(item));
	if (!s_bSeen)
	{
		s_bSeen = true;
		LogMessage("Strange display: read the first strange weapon (item %d, counter %d, count %d, %d strange parts)",
			GetEntProp(weapon, Prop_Send, "m_iItemDefinitionIndex"), type, steam, parts);
	}
	return parts;
}

static int StrangeHud_Find(const int[] ids, int count, int id)
{
	for (int i = 0; i < count; i++)
	{
		if (ids[i] == id)
		{
			return i;
		}
	}
	return -1;
}

/** Steam counts a kill of another player, never of a bot, and not a Spy's fake death. */
public void Event_StrangeKill(Event event, const char[] name, bool dontBroadcast)
{
	int victim = GetClientOfUserId(event.GetInt("userid"));
	int client = GetClientOfUserId(event.GetInt("attacker"));
	if (s_hTimer == null || client <= 0 || victim <= 0 || client == victim || IsFakeClient(client) || IsFakeClient(victim)
		|| (event.GetInt("death_flags") & TF_DEATHFLAG_DEADRINGER))
	{
		return;
	}
	int weapon = StrangeHud_WeaponOf(client, event.GetInt("weapon_def_index"));
	if (weapon == -1 || !StrangeHud_CanRead())
	{
		return;
	}
	StrangeItem item;
	char key[16];
	int type;
	int partTypes[STRANGE_PARTS], partCounts[STRANGE_PARTS];
	float now = GetEngineTime();
	if (StrangeHud_Read(client, weapon, now, item, key, sizeof(key), type, partTypes, partCounts) != -1 && type == STRANGE_KILLS)
	{
		Strange_Kill(item, now);
		s_Items[client].SetArray(key, item, sizeof(item));
		s_fDrawn[client] = 0.0; // draws at the next look
	}
}

/** The killer's weapon with the definition the kill names, or -1. */
static int StrangeHud_WeaponOf(int client, int defIndex)
{
	for (int slot = 0; slot <= 5; slot++)
	{
		int weapon = GetPlayerWeaponSlot(client, slot);
		if (weapon > MaxClients && GetEntProp(weapon, Prop_Send, "m_iItemDefinitionIndex") == defIndex)
		{
			return weapon;
		}
	}
	return -1;
}
