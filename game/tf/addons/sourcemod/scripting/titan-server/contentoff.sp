// titan-server: custom content off for a player whose Titan content is outdated (#1442).
// packwarn.sp decides who; everyone else keeps seeing and hearing everything.
//
// What one player can be spared, and where:
//   effects, trails, pets, emotes, snow   the plugins that draw them read it from titan-api
//                                         (`contentOff`, include/titan/lowperf.inc)
//   sounds                                here: the player is left out of a custom sound
//   skins of ours                         who does not have the files sees the class model
//                                         (titan-cosmetics/skin_viewers.sp, `contentCore`)
// What can't be hidden for one player: maps, sounds a map or plugin plays at a place in the
// world (ambient) and custom
// models of things that matter in the fight. A changed file of those needs a new name.

static bool s_bContentOff[MAXPLAYERS + 1];
/** How many players have it off: 0 almost always, and then the sound hook does nothing. */
static int s_iContentOff;

void ContentOff_Init()
{
	AddNormalSoundHook(Hook_ContentOffSound);
}

bool ContentOff_Is(int client)
{
	return s_bContentOff[client];
}

/** False when it can't be turned off here: no titan-api, or one older than the native. */
bool ContentOff_Set(int client, bool off)
{
	if (!g_bApi || GetFeatureStatus(FeatureType_Native, "TitanAPI_SetContentOff") != FeatureStatus_Available
		|| !TitanAPI_SetContentOff(client, off))
	{
		return false;
	}
	ContentOff_Mark(client, off);
	return true;
}

/** The player's launcher has our current files, or not. Does nothing with a titan-api older than the native. */
void ContentOff_SetCore(int client, bool core)
{
	if (g_bApi && GetFeatureStatus(FeatureType_Native, "TitanAPI_SetContentCore") == FeatureStatus_Available)
	{
		TitanAPI_SetContentCore(client, core);
	}
}

static void ContentOff_Mark(int client, bool off)
{
	if (s_bContentOff[client] != off)
	{
		s_bContentOff[client] = off;
		s_iContentOff += off ? 1 : -1;
	}
}

/** Also on a map change; titan-api forgets it at the same moment. */
void ContentOff_OnClientDisconnect(int client)
{
	ContentOff_Mark(client, false);
}

/** This plugin is reloaded: nobody is left to turn it on again. */
void ContentOff_OnPluginEnd()
{
	for (int client = 1; client <= MaxClients; client++)
	{
		if (s_bContentOff[client])
		{
			ContentOff_Set(client, false);
		}
	}
}

/** Runs for every sound the server plays, so the cheap checks come first. */
public Action Hook_ContentOffSound(int clients[MAXPLAYERS], int &numClients, char sample[PLATFORM_MAX_PATH],
	int &entity, int &channel, float &volume, int &level, int &pitch, int &flags,
	char soundEntry[PLATFORM_MAX_PATH], int &seed)
{
	if (s_iContentOff == 0)
	{
		return Plugin_Continue;
	}
	int first = 0;
	while (first < numClients && !s_bContentOff[clients[first]])
	{
		first++;
	}
	if (first >= numClients || !ContentOff_IsCustomSound(sample))
	{
		return Plugin_Continue;
	}
	int kept = first;
	for (int i = first + 1; i < numClients; i++)
	{
		if (!s_bContentOff[clients[i]])
		{
			clients[kept++] = clients[i];
		}
	}
	numClients = kept;
	return kept > 0 ? Plugin_Changed : Plugin_Stop;
}

/** Custom: the server offers the file for download. TF2's own sounds are never in that list. */
static bool ContentOff_IsCustomSound(const char[] sample)
{
	int table = FindStringTable("downloadables");
	if (table == INVALID_STRING_TABLE)
	{
		return false;
	}
	char path[PLATFORM_MAX_PATH];
	ContentOff_SoundPath(sample, path, sizeof(path));
	return FindStringIndex(table, path) != INVALID_STRING_INDEX;
}
