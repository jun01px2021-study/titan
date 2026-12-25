// titan-consumables: the Map Ballot (titantf/titan#1048). The player picks
// the next map from this server's map rotation in a menu (before anything is
// spent); the latest ballot takes over (takeover.sp). The pick holds over the
// rotation and the end-of-map vote: when anything else changes sm_nextmap,
// the ballot's map is set again. Only an in-game admin who sets the next map
// wins over it, and an admin or vote map change ends the map early; either
// way the ballot stays and is set again on the next map. It is done when its
// map starts. Off in MvM, Attack on Teufort and Dodgeball (Slots_ModeAllows), and
// on an idle server, where no next map comes by itself (titantf/titan#1814).

#define BALLOT_MAX_MAPS 64
#define BALLOT_MAX_REASSERTS 8

static bool s_bAdminPick;  // an in-game admin is setting the next map (OnLogAction)
static bool s_bYielded;    // ... and did: the ballot waits for the map after
static int s_iReasserts;

void Ballot_Init()
{
	ConVar next = FindConVar("sm_nextmap");
	if (next != null)
	{
		next.AddChangeHook(Ballot_OnNextmapChanged);
	}
}

/** Map names compare by display name (Workshop maps carry their id). */
static bool Ballot_SameMap(const char[] a, const char[] b)
{
	char da[PLATFORM_MAX_PATH], db[PLATFORM_MAX_PATH];
	if (!GetMapDisplayName(a, da, sizeof(da)))
	{
		strcopy(da, sizeof(da), a);
	}
	if (!GetMapDisplayName(b, db, sizeof(db)))
	{
		strcopy(db, sizeof(db), b);
	}
	return StrEqual(da, db, false);
}

static bool Ballot_IsCurrentMap(const char[] map)
{
	char current[PLATFORM_MAX_PATH];
	GetCurrentMap(current, sizeof(current));
	return Ballot_SameMap(current, map);
}

static void Ballot_Display(const char[] map, char[] out, int maxlen)
{
	if (!GetMapDisplayName(map, out, maxlen))
	{
		strcopy(out, maxlen, map);
	}
}

/** The maps of this server's rotation that can be picked now (on disk, not the current map). */
static ArrayList Ballot_Maps()
{
	ArrayList maps = new ArrayList(ByteCountToCells(PLATFORM_MAX_PATH));
	ArrayList cycle = new ArrayList(ByteCountToCells(PLATFORM_MAX_PATH));
	int serial = -1;
	ReadMapList(cycle, serial, "default", MAPLIST_FLAG_CLEARARRAY);
	char map[PLATFORM_MAX_PATH];
	for (int i = 0; i < cycle.Length && maps.Length < BALLOT_MAX_MAPS; i++)
	{
		cycle.GetString(i, map, sizeof(map));
		if (IsMapValid(map) && !Ballot_IsCurrentMap(map) && maps.FindString(map) == -1)
		{
			maps.PushString(map);
		}
	}
	delete cycle;
	return maps;
}

void Ballot_OnMapStart()
{
	s_bAdminPick = false;
	s_bYielded = false;
	s_iReasserts = 0;
	TakeoverClaim claim;
	if (Takeover_Current(TAKEOVER_BALLOT, false, claim) && Ballot_IsCurrentMap(claim.value))
	{
		LogMessage("Map Ballot: %s started (ballot of \"%s\", %s); the ballot is done", claim.value, claim.name, claim.steamId);
		Takeover_Clear(TAKEOVER_BALLOT);
	}
}

/** A ballot from an earlier map whose map has not come yet: set it again. */
void Ballot_OnConfigsExecuted()
{
	TakeoverClaim claim;
	if (Takeover_Current(TAKEOVER_BALLOT, false, claim) && IsMapValid(claim.value))
	{
		SetNextMap(claim.value);
		LogMessage("Map Ballot: %s is the next map again (ballot of \"%s\", %s)", claim.value, claim.name, claim.steamId);
	}
}

/** Refusals before the menu: the ballot is not spent. */
bool Ballot_CheckUsable(int client)
{
	ConVar idle = FindConVar("titan_idle");
	if (idle != null && idle.BoolValue)
	{
		Titan_PrintPlain(client, "\x07FF4040The map never changes by itself on the Idle server. Type !rtv to vote for another map. The item was not consumed.");
		return false;
	}
	if (Takeover_CooldownLeft(TAKEOVER_BALLOT) > 0)
	{
		Takeover_PrintCooldown(client, TAKEOVER_BALLOT);
		return false;
	}
	return true;
}

/** The pick menu; the consume is sent once a map is chosen. */
void Ballot_Choose(int client, int slot)
{
	ArrayList maps = Ballot_Maps();
	if (maps.Length == 0)
	{
		delete maps;
		Titan_PrintPlain(client, "\x07FF4040No other map of this server's rotation can be picked right now. The item was not consumed.");
		return;
	}
	Menu menu = new Menu(Ballot_MenuHandler);
	Titan_MenuTitle(menu, "Map Ballot: pick the next map");
	char map[PLATFORM_MAX_PATH], display[PLATFORM_MAX_PATH], info[PLATFORM_MAX_PATH + 8];
	for (int i = 0; i < maps.Length; i++)
	{
		maps.GetString(i, map, sizeof(map));
		Ballot_Display(map, display, sizeof(display));
		Format(info, sizeof(info), "%d|%s", slot, map);
		menu.AddItem(info, display);
	}
	delete maps;
	menu.Display(client, 30);
}

public int Ballot_MenuHandler(Menu menu, MenuAction action, int client, int param)
{
	if (action == MenuAction_Select)
	{
		char info[PLATFORM_MAX_PATH + 8];
		menu.GetItem(param, info, sizeof(info));
		int sep = FindCharInString(info, '|');
		int slot = StringToInt(info);
		if (sep == -1 || !IsMapValid(info[sep + 1]) || Ballot_IsCurrentMap(info[sep + 1]))
		{
			Titan_PrintPlain(client, "\x07FF4040That map can no longer be picked. The item was not consumed.");
		}
		else if (Slots_StillUsable(client, slot, "Item_MapBallot"))
		{
			Slots_Emit(client, slot, 0, info[sep + 1]);
		}
	}
	else if (action == MenuAction_End)
	{
		delete menu;
	}
	return 0;
}

/** Applied consume: the chosen map becomes the next map. False = refund. */
bool Ballot_Apply(int client, const char[] map)
{
	if (map[0] == '\0' || !IsMapValid(map) || Ballot_IsCurrentMap(map))
	{
		return false;
	}
	TakeoverClaim previous;
	bool took = Takeover_Claim(TAKEOVER_BALLOT, client, map, false, previous);
	s_bYielded = false;
	s_bAdminPick = false;
	s_iReasserts = 0;
	SetNextMap(map);
	char display[PLATFORM_MAX_PATH], name[TITAN_CHAT_NAME_BYTES];
	Ballot_Display(map, display, sizeof(display));
	TitanChat_StyledName(client, name, sizeof(name));
	Titan_PrintPlainAll("%s used a \x07008EC1Map Ballot\x01: the next map is \x07FFD700%s\x01.", name, display);
	if (took)
	{
		char before[PLATFORM_MAX_PATH];
		Ballot_Display(previous.value, before, sizeof(before));
		Titan_PrintPlainAll("It replaces the ballot of %s (%s).", previous.name, before);
		LogMessage("Map Ballot: %L set the next map to %s, taking over \"%s\" (%s, %s)", client, map, previous.name, previous.steamId, previous.value);
	}
	else
	{
		LogMessage("Map Ballot: %L set the next map to %s", client, map);
	}
	return true;
}

/** basecommands logs an admin's sm_setnextmap (and sm_cvar sm_nextmap) before the change. */
public Action OnLogAction(Handle source, Identity ident, int client, int target, const char[] message)
{
	if (client > 0 && (StrContains(message, "\" changed nextmap to \"") != -1
		|| StrContains(message, "\" changed cvar \"sm_nextmap\" to \"") != -1))
	{
		s_bAdminPick = true;
	}
	return Plugin_Continue;
}

public void Ballot_OnNextmapChanged(ConVar convar, const char[] oldValue, const char[] newValue)
{
	TakeoverClaim claim;
	if (newValue[0] == '\0' || !Takeover_Current(TAKEOVER_BALLOT, false, claim) || Ballot_SameMap(newValue, claim.value))
	{
		return;
	}
	if (s_bAdminPick)
	{
		s_bAdminPick = false;
		s_bYielded = true;
		LogMessage("Map Ballot: an admin set the next map to %s; the ballot for %s waits for the map after", newValue, claim.value);
		return;
	}
	if (s_bYielded || s_iReasserts >= BALLOT_MAX_REASSERTS)
	{
		return;
	}
	s_iReasserts++;
	RequestFrame(Ballot_Reassert);
}

public void Ballot_Reassert(any data)
{
	TakeoverClaim claim;
	char next[PLATFORM_MAX_PATH];
	if (s_bYielded || !Takeover_Current(TAKEOVER_BALLOT, false, claim) || !IsMapValid(claim.value)
		|| (GetNextMap(next, sizeof(next)) && Ballot_SameMap(next, claim.value)))
	{
		return;
	}
	SetNextMap(claim.value);
	char display[PLATFORM_MAX_PATH];
	Ballot_Display(claim.value, display, sizeof(display));
	Titan_PrintPlainAll("Map Ballot: \x07FFD700%s\x01 stays the next map (picked by %s).", display, claim.name);
	LogMessage("Map Ballot: the next map changed to %s; set back to %s (ballot of \"%s\")", next, claim.value, claim.name);
}
