// titan-server: x1000 weapon stats for bots (titantf/titan#323).
// tf2x1000 gives players' weapons the server's x1000 stats
// (configs/x1000.default.txt) but leaves bots on stock weapons. While tf2x1000
// runs (tf2x1000_enabled 1), every TFBot gets the same stats on each weapon
// after its loadout is given (post_inventory_application): by defindex, else
// by classname, as a normal x1000 player has them. The values are set, never
// multiplied, so a regenerate or a second pass changes nothing.
// Skipped: MvM (titan-mvm scales the robots with its own x1000 factor) and the
// legend robots of titan-legends (stats.sp gives them x1000 stats of their own).
// `titan_bots_x1000 0` turns it off. Needs tf2attributes (optional: without it
// nothing happens).

#define BOTX1000_CONFIG     "configs/x1000.default.txt"
#define BOTX1000_MAX_PER    16
#define BOTX1000_SLOTS      6

ConVar g_cvBotX1000;
KeyValues g_kvBotX1000;
bool g_bBotX1000Loaded;

void BotX1000_Init()
{
	g_cvBotX1000 = CreateConVar("titan_bots_x1000", "1", "1 = while tf2x1000 runs, bots get the server's x1000 weapon stats (configs/x1000.default.txt) like players (#323). Never in MvM or on legend robots.", _, true, 0.0, true, 1.0);
	HookEvent("post_inventory_application", BotX1000_OnInventory);
}

void BotX1000_OnMapStart()
{
	// Re-read at each map, so a changed config needs no plugin reload.
	g_bBotX1000Loaded = false;
	delete g_kvBotX1000;
}

static bool BotX1000_Active()
{
	if (!g_cvBotX1000.BoolValue || Titan_IsMvM())
	{
		return false;
	}
	ConVar cv = FindConVar("tf2x1000_enabled");
	return cv != null && cv.BoolValue
		&& GetFeatureStatus(FeatureType_Native, "TF2Attrib_SetByName") == FeatureStatus_Available;
}

/** A legend robot of titan-legends ("Legend IV · Name", or its neutral bot before the rename). */
bool Bots_IsLegend(int client)
{
	char name[MAX_NAME_LENGTH];
	GetClientName(client, name, sizeof(name));
	return (strncmp(name, "Legend ", 7) == 0 && StrContains(name, " · ") != -1)
		|| strncmp(name, "TitanLegend", 11) == 0;
}

public void BotX1000_OnInventory(Event event, const char[] name, bool dontBroadcast)
{
	int client = GetClientOfUserId(event.GetInt("userid"));
	if (client <= 0 || !IsClientInGame(client) || !IsFakeClient(client) || IsClientSourceTV(client) || IsClientReplay(client))
	{
		return;
	}
	if (!BotX1000_Active())
	{
		return;
	}
	// Next frame: after the other plugins that hand out or swap weapons on this event.
	RequestFrame(BotX1000_Apply, GetClientUserId(client));
}

public void BotX1000_Apply(int userid)
{
	int client = GetClientOfUserId(userid);
	if (client <= 0 || !IsClientInGame(client) || !IsPlayerAlive(client) || Bots_IsLegend(client) || !BotX1000_Active())
	{
		return;
	}
	if (!BotX1000_Load())
	{
		return;
	}
	for (int slot = 0; slot < BOTX1000_SLOTS; slot++)
	{
		int weapon = GetPlayerWeaponSlot(client, slot);
		if (weapon > MaxClients && IsValidEntity(weapon))
		{
			BotX1000_ApplyWeapon(weapon);
		}
	}
}

static bool BotX1000_Load()
{
	if (!g_bBotX1000Loaded)
	{
		g_bBotX1000Loaded = true;
		char path[PLATFORM_MAX_PATH];
		BuildPath(Path_SM, path, sizeof(path), BOTX1000_CONFIG);
		g_kvBotX1000 = new KeyValues("tf2x1000_base_items");
		if (!FileExists(path) || !g_kvBotX1000.ImportFromFile(path))
		{
			LogError("Bot x1000: %s is missing or does not parse; bots keep stock weapons (#323)", BOTX1000_CONFIG);
			delete g_kvBotX1000;
		}
	}
	return g_kvBotX1000 != null;
}

/** The server's x1000 stats of this weapon (by defindex, else classname). */
static void BotX1000_ApplyWeapon(int weapon)
{
	char key[64];
	g_kvBotX1000.Rewind();
	IntToString(GetEntProp(weapon, Prop_Send, "m_iItemDefinitionIndex"), key, sizeof(key));
	if (!g_kvBotX1000.JumpToKey(key))
	{
		GetEntityClassname(weapon, key, sizeof(key));
		if (!g_kvBotX1000.JumpToKey(key))
		{
			return;
		}
	}
	if (g_kvBotX1000.GotoFirstSubKey(false))
	{
		int count = 0;
		do
		{
			g_kvBotX1000.GetSectionName(key, sizeof(key));
			TF2Attrib_SetByName(weapon, key, g_kvBotX1000.GetFloat(NULL_STRING));
			count++;
		}
		while (count < BOTX1000_MAX_PER && g_kvBotX1000.GotoNextKey(false));
	}
	g_kvBotX1000.Rewind();
}
