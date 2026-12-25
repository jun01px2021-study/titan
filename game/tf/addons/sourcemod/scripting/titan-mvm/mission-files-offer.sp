// titan-mvm: which missions' files a first join downloads (titantf/titan#1690). TF2 fetches the files of a join
// one by one, and a map can have 60 missions with 1,000 custom files between them, while 6 of 7 rounds of a map play
// one mission only. So the download list gets the files of the mission this map starts with, and those of the
// missions somebody switched to here in the last OFFER_DAYS days. mission-files.sp still precaches for all of them.
//
// After a switch to another mission its files go in the list at once, for everyone who joins from then on. Players
// who are here already and do not have Titan Launcher are told how to get them. The missions switched to are kept in
// OFFER_FILE without player data, "<unix time> <mission>" per line.
//
// Log line (grep "mission files:"):
//   mission files: a switch to <mission> put <n> more files in the download list

#include "mission-files-offer-pure.sp"

#define OFFER_FILE "data/titan-mission-switches.txt"
#define OFFER_LOOK 2.0
/** TF2 starts a map with the map's own mission, before ours loads (mission-wait.sp): not a switch until then. */
#define OFFER_SETTLE 30.0

/** Lower-case mission -> unix time of the last switch to it on this server. */
static StringMap s_OfferSwitched;
/** Lower-case missions of this map whose files are in the download list. */
static StringMap s_OfferListed;
static char s_sOfferPicked[PLATFORM_MAX_PATH];
static char s_sOfferLast[PLATFORM_MAX_PATH];

/** The mission this map starts with, "" for none (Mission_LoadRandom). */
void MissionOffer_Picked(const char[] popfile)
{
	strcopy(s_sOfferPicked, sizeof(s_sOfferPicked), popfile);
}

/** Before the files of this map's missions are looked up. */
void MissionOffer_OnMapStart()
{
	if (s_OfferSwitched == null)
	{
		MissionOffer_Read();
		s_OfferListed = new StringMap();
	}
	s_OfferListed.Clear();
	s_sOfferLast[0] = '\0';
	CreateTimer(OFFER_LOOK, MissionOffer_Look, _, TIMER_REPEAT | TIMER_FLAG_NO_MAPCHANGE);
}

/** The files of this mission go in the download list at map start. */
bool MissionOffer_Wants(const char[] popfile)
{
	char key[PLATFORM_MAX_PATH];
	strcopy(key, sizeof(key), popfile);
	Mission_Lower(key);
	int at;
	bool wants = StrEqual(popfile, s_sOfferPicked, false)
		|| (s_OfferSwitched.GetValue(key, at) && GetTime() - at < OFFER_DAYS * 86400);
	if (wants)
	{
		s_OfferListed.SetValue(key, true);
	}
	return wants;
}

public Action MissionOffer_Look(Handle timer)
{
	char running[PLATFORM_MAX_PATH];
	Mvm_Popfile(running, sizeof(running));
	if (running[0] == '\0' || StrEqual(running, s_sOfferLast, false))
	{
		return Plugin_Continue;
	}
	bool picked = StrEqual(running, s_sOfferPicked, false);
	if (s_sOfferLast[0] == '\0' && !picked && GetGameTime() < OFFER_SETTLE)
	{
		return Plugin_Continue;
	}
	strcopy(s_sOfferLast, sizeof(s_sOfferLast), running);
	ArrayList list = picked ? null : Mission_CurrentPopfiles();
	if (list == null || Mission_FindName(list, running) == -1)
	{
		return Plugin_Continue;
	}
	char key[PLATFORM_MAX_PATH];
	strcopy(key, sizeof(key), running);
	Mission_Lower(key);
	s_OfferSwitched.SetValue(key, GetTime());
	MissionOffer_Write();
	bool listed;
	if (!s_OfferListed.GetValue(key, listed))
	{
		s_OfferListed.SetValue(key, true);
		MissionOffer_Add(running);
	}
	return Plugin_Continue;
}

static void MissionOffer_Add(const char[] popfile)
{
	int table = FindStringTable("downloadables");
	if (table == INVALID_STRING_TABLE)
	{
		return;
	}
	int before = GetStringTableNumStrings(table);
	MissionFiles_AddMission(popfile);
	int added = GetStringTableNumStrings(table) - before;
	LogMessage("mission files: a switch to %s put %d more files in the download list", popfile, added);
	if (added <= 0)
	{
		return;
	}
	for (int i = 1; i <= MaxClients; i++)
	{
		if (Mvm_IsHuman(i) && !MissionOffer_HasPack(i))
		{
			Titan_PrintToChat(i, "This mission has its own robot pictures or sounds. If you miss some, reconnect to download them.");
		}
	}
}

/** The player's Titan Launcher keeps our files up to date (titan-server/packwarn.sp). */
static bool MissionOffer_HasPack(int client)
{
	int core = 0;
	return g_bApi && GetFeatureStatus(FeatureType_Native, "TitanAPI_GetSetting") == FeatureStatus_Available
		&& TitanAPI_GetSetting(client, "contentCore", core) && core != 0;
}

static void MissionOffer_Read()
{
	s_OfferSwitched = new StringMap();
	char path[PLATFORM_MAX_PATH], line[PLATFORM_MAX_PATH + 16], mission[PLATFORM_MAX_PATH];
	BuildPath(Path_SM, path, sizeof(path), OFFER_FILE);
	File file = OpenFile(path, "r");
	int now = GetTime();
	int at;
	while (file != null && file.ReadLine(line, sizeof(line)))
	{
		if (Offer_Parse(line, now, at, mission, sizeof(mission)))
		{
			s_OfferSwitched.SetValue(mission, at);
		}
	}
	delete file;
}

static void MissionOffer_Write()
{
	char path[PLATFORM_MAX_PATH], mission[PLATFORM_MAX_PATH];
	BuildPath(Path_SM, path, sizeof(path), OFFER_FILE);
	File file = OpenFile(path, "w");
	if (file == null)
	{
		LogError("titan-mvm: cannot write %s", path);
		return;
	}
	int now = GetTime();
	int at;
	StringMapSnapshot missions = s_OfferSwitched.Snapshot();
	for (int i = 0; i < missions.Length; i++)
	{
		missions.GetKey(i, mission, sizeof(mission));
		if (s_OfferSwitched.GetValue(mission, at) && now - at < OFFER_DAYS * 86400)
		{
			file.WriteLine("%d %s", at, mission);
		}
	}
	delete missions;
	delete file;
}
