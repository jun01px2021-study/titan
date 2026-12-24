// titan-legends: the legends a Legend Egg can hatch (#1974). Eggs are for fun
// and work for good, so they do not look at the awake legends of the poll
// (g_Legends): this list keeps all seven, whether a legend is awake, asleep or
// beaten, with the event on or over. Each good answer of `GET /legends` fills
// it by slot (`roster`: all seven; an API without it: `rematches`, the beaten
// ones, and `legends`, the awake ones), and a slot the answer leaves out keeps
// what it had. The last good copy of each slot is on disk
// (data/titan-legends/egg-<slot>.json), so eggs hatch after a restart while the
// API is away. A legend from here has its full health and never touches the
// shared one (LEGENDS_ORIGIN_EGG, egg-pure.sp). Staff bring a beaten legend
// back from this list too (sm_spawnlegend, admin.sp).

#define EGG_ROSTER_DIR "data/titan-legends"

/** The legend of each slot (slot - 1); `id` is empty while it is not known. */
Legend g_EggRoster[LEGENDS_EGG_SLOTS];
/** The slot's copy was written on this map: once a map is enough. */
static bool s_bRosterSaved[LEGENDS_EGG_SLOTS];
/** Legends known at the last log line. */
static int s_iRosterLogged = -1;

/** OnPluginStart: the saved copies. A frame each, so a broken file costs its own slot only. */
void EggRoster_Init()
{
	for (int slot = 1; slot <= LEGENDS_EGG_SLOTS; slot++)
	{
		RequestFrame(EggRoster_LoadFrame, slot);
	}
}

void EggRoster_OnMapStart()
{
	for (int i = 0; i < LEGENDS_EGG_SLOTS; i++)
	{
		s_bRosterSaved[i] = false;
	}
}

static void EggRoster_Path(int slot, char[] out, int maxlen)
{
	BuildPath(Path_SM, out, maxlen, EGG_ROSTER_DIR ... "/egg-%d.json", slot);
}

public void EggRoster_LoadFrame(any slot)
{
	char path[PLATFORM_MAX_PATH];
	EggRoster_Path(slot, path, sizeof(path));
	if (g_EggRoster[slot - 1].id[0] == '\0' && FileExists(path))
	{
		JSONObject row = JSONObject.FromFile(path);
		if (row != null)
		{
			Legend legend;
			if (Poll_ReadLegend(row, legend) && legend.slot == slot)
			{
				EggRoster_Put(legend);
			}
			delete row;
		}
	}
	if (slot == LEGENDS_EGG_SLOTS)
	{
		EggRoster_Log("the saved copy");
	}
}

/** Keep `legend` for its slot; false when no robot can be built from it (the slot keeps what it had). */
static bool EggRoster_Put(Legend legend)
{
	if (!Legends_EggRowUsable(legend.slot, legend.classType, legend.robotHealth, legend.maxHealth))
	{
		return false;
	}
	legend.health = legend.maxHealth; // its own fight, whatever is left of the shared pool
	strcopy(legend.phase, sizeof(legend.phase), "armour");
	g_EggRoster[legend.slot - 1] = legend;
	return true;
}

/** A good answer of the API: every legend in it, by slot. */
void EggRoster_Read(JSONObject root)
{
	if (!EggRoster_ReadList(root, "roster"))
	{
		EggRoster_ReadList(root, "rematches");
		EggRoster_ReadList(root, "legends");
	}
	EggRoster_Log("the API");
}

/** The legends of list `key`; false when the answer has none there. */
static bool EggRoster_ReadList(JSONObject root, const char[] key)
{
	if (!root.HasKey(key) || root.IsNull(key))
	{
		return false;
	}
	JSONArray list = view_as<JSONArray>(root.Get(key));
	if (list == null)
	{
		return false;
	}
	bool found = false;
	for (int i = 0; i < list.Length; i++)
	{
		JSONObject row = view_as<JSONObject>(list.Get(i));
		if (row == null)
		{
			continue;
		}
		Legend legend;
		if (Poll_ReadLegend(row, legend) && EggRoster_Put(legend))
		{
			found = true;
			EggRoster_Save(legend.slot, row);
		}
		delete row;
	}
	delete list;
	return found;
}

/** The slot's copy on disk, once a map: written beside the old one first, so a crash never leaves half a file. */
static void EggRoster_Save(int slot, JSONObject row)
{
	if (s_bRosterSaved[slot - 1])
	{
		return;
	}
	s_bRosterSaved[slot - 1] = true;
	char path[PLATFORM_MAX_PATH], fresh[PLATFORM_MAX_PATH];
	BuildPath(Path_SM, path, sizeof(path), EGG_ROSTER_DIR);
	if (!DirExists(path))
	{
		CreateDirectory(path, 509); // 0775
	}
	EggRoster_Path(slot, path, sizeof(path));
	FormatEx(fresh, sizeof(fresh), "%s.new", path);
	bool saved = row.ToFile(fresh);
	if (saved && FileExists(path))
	{
		DeleteFile(path);
	}
	if (!saved || !RenameFile(path, fresh))
	{
		LogError("Legend egg: could not write %s, so after a restart without the API this legend cannot hatch", path);
	}
}

static void EggRoster_Log(const char[] source)
{
	int known = 0;
	for (int i = 0; i < LEGENDS_EGG_SLOTS; i++)
	{
		known += g_EggRoster[i].id[0] != '\0' ? 1 : 0;
	}
	if (known != s_iRosterLogged)
	{
		s_iRosterLogged = known;
		LogMessage("Legend egg: %d of %d legends can hatch, awake or beaten (from %s, #1974)", known, LEGENDS_EGG_SLOTS, source);
	}
}

/** Index of the legend staff named (id, numeral or part of the name), awake or not; -1 when none. */
int EggRoster_Find(const char[] query)
{
	for (int i = 0; i < LEGENDS_EGG_SLOTS; i++)
	{
		if (g_EggRoster[i].id[0] != '\0' && (StrEqual(query, g_EggRoster[i].id, false) || StrEqual(query, g_EggRoster[i].numeral, false)))
		{
			return i;
		}
	}
	for (int i = 0; i < LEGENDS_EGG_SLOTS; i++)
	{
		if (g_EggRoster[i].id[0] != '\0' && StrContains(g_EggRoster[i].name, query, false) != -1)
		{
			return i;
		}
	}
	return -1;
}
