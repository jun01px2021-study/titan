// titan-api: a player whose Titan content is outdated sees no custom content (titantf/titan#1442).
// titan-server decides it (titan-server/packwarn.sp); it lasts for the map and is never saved.
// Every plugin reads it as the setting `contentOff`, which only this file answers, and gets the
// `settings` section forward when it changes. The player's own settings stay as they are.

static bool s_bContentOff[MAXPLAYERS + 1];
/** The player's launcher has our current files: the setting `contentCore` (titantf/titan#2074). */
static bool s_bContentCore[MAXPLAYERS + 1];

void ContentOff_RegisterNatives()
{
	CreateNative("TitanAPI_SetContentOff", Native_SetContentOff);
	CreateNative("TitanAPI_SetContentCore", Native_SetContentCore);
}

/** A client connects or leaves; a map change counts too, and titan-server asks again on the new map. */
void ContentOff_Reset(int client)
{
	s_bContentOff[client] = false;
	s_bContentCore[client] = false;
}

/** Also for a player whose profile is not loaded: which files they have does not come from there. */
public any Native_SetContentCore(Handle plugin, int numParams)
{
	int client = GetNativeCell(1);
	if (client < 1 || client > MaxClients || !IsClientConnected(client))
	{
		return false;
	}
	s_bContentCore[client] = GetNativeCell(2) != 0;
	return true;
}

public any Native_SetContentOff(Handle plugin, int numParams)
{
	int client = GetNativeCell(1);
	bool off = GetNativeCell(2) != 0;
	if (client < 1 || client > MaxClients || g_Flat[client] == null)
	{
		return false;
	}
	if (s_bContentOff[client] == off)
	{
		return true;
	}
	s_bContentOff[client] = off;
	if (IsClientInGame(client))
	{
		ArrayList sections = new ArrayList(ByteCountToCells(64));
		sections.PushString("settings");
		Players_FireSectionsUpdated(client, sections);
		delete sections;
	}
	return true;
}

/**
 * Settings that are not answered from what is saved: `contentOff` and `contentCore`, and `hideEffects` and
 * `snow` for a player with content off or in Low Performance Mode (titan/lowperf.inc).
 */
bool ContentOff_Answers(int client, const char[] key, int &answer)
{
	if (client < 1 || client > MaxClients)
	{
		return false;
	}
	if (StrEqual(key, "contentCore"))
	{
		answer = s_bContentCore[client] ? 1 : 0;
		return true;
	}
	if (g_Flat[client] == null)
	{
		return false;
	}
	if (StrEqual(key, "contentOff"))
	{
		answer = s_bContentOff[client] ? 1 : 0;
		return true;
	}
	bool effects = StrEqual(key, "hideEffects");
	if (!effects && !StrEqual(key, "snow"))
	{
		return false;
	}
	char low[8];
	if (!s_bContentOff[client]
		&& (!g_Flat[client].GetString("settings.lowPerformance", low, sizeof(low)) || Titan_StringToIntClamped(low) == 0))
	{
		return false;
	}
	answer = effects ? 1 : 0;
	return true;
}
