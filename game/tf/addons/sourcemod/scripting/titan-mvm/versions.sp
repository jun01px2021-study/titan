// titan-mvm: what a run was played with (#1845), sent with every wave and mission: the lists of weapon
// stats and their versions, a fingerprint of the mission file and the version of the server. Runs of
// two versions are not alike, so the website can keep them apart.
//
// tf2x1000 and tf2x10 tell their lists in tf2x1000_lists and tf2x10_lists (tf2x1000/balance.sp). A
// list that changes during a run is sent in both versions, and the run is not ranked.
//
// Log line (grep "versions:"):
//   versions: this run plays with <lists | no weapon list>, mission <fingerprint>

static char s_sVersions[256];                   // the lists of the run
static bool s_bVersionsChanged;                 // one of them had another version before
static char s_sVersionsFile[PLATFORM_MAX_PATH]; // the mission s_sVersionsHash is of
static char s_sVersionsHash[12];

/** The lists in use now. */
static void Versions_Now(char[] out, int maxlen)
{
	static const char lists[][] = { "tf2x1000_lists", "tf2x10_lists" };
	static const char on[][] = { "tf2x1000_enabled", "tf2x10_enabled" };
	char text[96];
	out[0] = '\0';
	for (int i = 0; i < sizeof(lists); i++)
	{
		ConVar shown = FindConVar(lists[i]);
		ConVar enabled = FindConVar(on[i]);
		if (shown == null || enabled == null || !enabled.BoolValue)
		{
			continue;
		}
		shown.GetString(text, sizeof(text));
		if (text[0] != '\0')
		{
			Format(out, maxlen, "%s%s%s", out, out[0] == '\0' ? "" : " ", text);
		}
	}
}

/** From Times_OnWaveStart. `fresh`: a new run starts. */
void Versions_OnWaveStart(bool fresh)
{
	if (!fresh)
	{
		return;
	}
	s_sVersions[0] = '\0';
	s_bVersionsChanged = false;
	Versions_Same();
	Versions_ReadMission();
	LogMessage("versions: this run plays with %s, mission %s", s_sVersions[0] == '\0' ? "no weapon list" : s_sVersions, s_sVersionsHash);
}

/** Looks at the lists again. False once one of them changed during the run. */
bool Versions_Same()
{
	char now[256];
	Versions_Now(now, sizeof(now));
	if (Versions_Merge(s_sVersions, sizeof(s_sVersions), now))
	{
		s_bVersionsChanged = true;
	}
	return !s_bVersionsChanged;
}

/** The fingerprint of the loaded mission file, once per mission. */
static void Versions_ReadMission()
{
	char path[PLATFORM_MAX_PATH];
	int resource = Mvm_ObjectiveResource();
	if (resource != -1)
	{
		GetEntPropString(resource, Prop_Send, "m_iszMvMPopfileName", path, sizeof(path));
	}
	if (StrEqual(path, s_sVersionsFile))
	{
		return;
	}
	strcopy(s_sVersionsFile, sizeof(s_sVersionsFile), path);
	s_sVersionsHash[0] = '\0';
	File file = path[0] == '\0' ? null : OpenFile(path, "rb", true);
	if (file == null)
	{
		return;
	}
	int bytes[1024], count;
	int hash = VERSIONS_HASH;
	while ((count = file.Read(bytes, sizeof(bytes), 1)) > 0)
	{
		hash = Versions_Hash(hash, bytes, count);
	}
	delete file;
	FormatEx(s_sVersionsHash, sizeof(s_sVersionsHash), "%08x", hash);
}

void Versions_OnMapStart()
{
	s_sVersionsFile[0] = '\0'; // the file may be a newer one
	s_sVersionsHash[0] = '\0';
}

/** Adds "versions" to an event. */
void Versions_AddTo(JSONObject payload)
{
	char parts[16][VERSIONS_ENTRY], list[VERSIONS_ENTRY];
	int version;
	JSONArray lists = new JSONArray();
	int count = ExplodeString(s_sVersions, " ", parts, sizeof(parts), sizeof(parts[]));
	for (int i = 0; i < count; i++)
	{
		if (Versions_Split(parts[i], list, sizeof(list), version))
		{
			JSONObject row = new JSONObject();
			row.SetString("list", list);
			row.SetInt("version", version);
			lists.Push(row);
			delete row;
		}
	}
	JSONObject versions = new JSONObject();
	versions.Set("lists", lists);
	delete lists;
	if (s_sVersionsHash[0] != '\0')
	{
		versions.SetString("mission", s_sVersionsHash);
	}
	versions.SetString("server", TITAN_VERSION);
	payload.Set("versions", versions);
	delete versions;
}
