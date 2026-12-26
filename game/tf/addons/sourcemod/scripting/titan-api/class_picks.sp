// titan-api: a class's own loadout picks (#2024). The `loadout` section has the
// slots all classes share and, per class, only the slots that class fills
// itself. Every plugin keeps reading "loadout.slots.<slot>.*": the read answers
// with the pick of the class the player spawned as, when there is one, and with
// the shared slot otherwise. Other plugins need no code of their own; a player
// who changes class gets one "loadout" section update before the other spawn
// hooks run. Players without class picks cost one bool check.

/** Some class of the player has a pick of its own in the loaded preset. */
static bool s_HasPicks[MAXPLAYERS + 1];
/** The class the player last spawned as, 0 before the first spawn. */
static int s_Class[MAXPLAYERS + 1];

void ClassPicks_Init()
{
	HookEvent("player_spawn", Event_ClassPicksSpawn, EventHookMode_Pre);
	LogMessage("%s class picks ready: a loadout slot can differ per class", PLUGIN_TAG);
}

/** Fresh player. In game already (titan-api was loaded late, or Steam answered late): no spawn will tell the class. */
void ClassPicks_Reset(int client)
{
	s_HasPicks[client] = false;
	s_Class[client] = IsClientInGame(client) && HasEntProp(client, Prop_Send, "m_iClass")
		? GetEntProp(client, Prop_Send, "m_iClass") : 0;
}

/** A flat value came in, from the API or from the cache. */
void ClassPicks_OnValue(int client, const char[] path)
{
	if (!s_HasPicks[client] && ClassPicks_IsPick(path))
	{
		s_HasPicks[client] = true;
	}
}

/** The section's old values are gone; the new ones follow. */
void ClassPicks_OnSectionRemoved(int client, const char[] section)
{
	if (StrEqual(section, "loadout"))
	{
		s_HasPicks[client] = false;
	}
}

/** Point a read or a local write of a shared slot at the class's own pick, when it has one. */
void ClassPicks_Redirect(int client, char[] path, int maxlen)
{
	char own[PATH_LEN], mark[PATH_LEN];
	if (s_HasPicks[client] && ClassPicks_Path(path, s_Class[client], own, sizeof(own), mark, sizeof(mark))
		&& g_Flat[client].ContainsKey(mark))
	{
		strcopy(path, maxlen, own);
	}
}

public void Event_ClassPicksSpawn(Event event, const char[] name, bool dontBroadcast)
{
	int client = GetClientOfUserId(event.GetInt("userid"));
	int classType = event.GetInt("class");
	if (client == 0 || classType == 0 || classType == s_Class[client])
	{
		return;
	}
	s_Class[client] = classType;
	if (!s_HasPicks[client] || !g_bLoaded[client] || !IsClientInGame(client))
	{
		return;
	}
	ArrayList sections = new ArrayList(ByteCountToCells(64));
	sections.PushString("loadout");
	Players_FireSectionsUpdated(client, sections);
	delete sections;
}
