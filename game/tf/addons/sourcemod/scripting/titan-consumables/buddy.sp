// titan-consumables: the Buddy Bond (titantf/titan#935). The user picks a teammate,
// and until the map ends both earn 25% more XP while they are alive, on the same
// team and within BUDDY_RANGE units of each other.
//
// This plugin never names an amount. It only tells the site whether the two are
// together (`store.buddy`), when that changes and every BUDDY_REFRESH seconds. The
// site checks the used item and adds the percentage to its own XP boosts. A bond
// it hears nothing about stops counting after 90 seconds.
//
// A player is in one bond at a time. It ends when one of the two leaves, with the
// map and with the plugin. It lasts through rounds, deaths and team changes; it just
// gives nothing while the two are on different teams.

#define BUDDY_RANGE 1000.0
#define BUDDY_TICK 5.0
#define BUDDY_GAP 10.0     // seconds between two reports of one bond
#define BUDDY_REFRESH 60.0 // seconds; under the site's 90
#define BUDDY_PICK_SECONDS 20

enum struct BuddyBond
{
	int buddy;         // userid of the picked teammate, 0 = no bond
	char eventId[80];  // of the consume
	char steamId[24];  // of the picked teammate
	bool near;         // what the site was told last
	float sentAt;      // GetGameTime() of that
}

static BuddyBond s_Buddy[MAXPLAYERS + 1]; // by the user of the item
static Handle s_hBuddyTimer;

/** The user of the bond this player is in, on either side. 0 = none. */
static int Buddy_OwnerOf(int client)
{
	if (s_Buddy[client].buddy != 0)
	{
		return client;
	}
	int userid = GetClientUserId(client);
	for (int i = 1; i <= MaxClients; i++)
	{
		if (s_Buddy[i].buddy == userid)
		{
			return i;
		}
	}
	return 0;
}

static bool Buddy_CanPick(int client, int target)
{
	return target != client && Cons_IsHuman(target) && GetClientTeam(target) == GetClientTeam(client)
		&& !Potato_IsAfk(target) && Buddy_OwnerOf(target) == 0;
}

/** Refusals before the picker and before the consume: the Buddy Bond is not spent. */
bool Buddy_CheckUsable(int client)
{
	if (Buddy_OwnerOf(client) != 0)
	{
		Titan_PrintPlain(client, "\x07FF4040You are in a Buddy Bond already. The item was not consumed.");
		return false;
	}
	for (int target = 1; target <= MaxClients; target++)
	{
		if (Buddy_CanPick(client, target))
		{
			return true;
		}
	}
	Titan_PrintPlain(client, "\x07FF4040No teammate can be picked right now. The item was not consumed.");
	return false;
}

/** The picker: every teammate who is not in a bond. */
void Buddy_Choose(int client, int slot)
{
	Menu menu = new Menu(Buddy_PickHandler);
	Titan_MenuTitle(menu, "Buddy Bond\n \nPick a teammate. Until the map ends you both\nearn 25%% more XP while you are close together.");
	char info[24], name[MAX_NAME_LENGTH];
	for (int target = 1; target <= MaxClients; target++)
	{
		if (Buddy_CanPick(client, target))
		{
			Format(info, sizeof(info), "%d|%d", slot, GetClientUserId(target));
			GetClientName(target, name, sizeof(name));
			menu.AddItem(info, name);
		}
	}
	menu.Display(client, BUDDY_PICK_SECONDS);
}

public int Buddy_PickHandler(Menu menu, MenuAction action, int client, int param)
{
	if (action == MenuAction_Select)
	{
		char info[24];
		menu.GetItem(param, info, sizeof(info));
		int sep = FindCharInString(info, '|');
		int slot = StringToInt(info);
		int target = sep == -1 ? 0 : GetClientOfUserId(StringToInt(info[sep + 1]));
		if (!Slots_StillUsable(client, slot, BUDDY_FUNCTION))
		{
			return 0;
		}
		if (!Buddy_CanPick(client, target))
		{
			Titan_PrintPlain(client, "\x07FF4040That teammate can no longer be picked. The item was not consumed.");
			return 0;
		}
		char choice[16];
		IntToString(GetClientUserId(target), choice, sizeof(choice));
		Slots_Emit(client, slot, GetClientUserId(target), choice);
	}
	else if (action == MenuAction_Cancel && param != MenuCancel_Disconnected && Cons_IsHuman(client))
	{
		Titan_PrintPlain(client, "Nobody was picked. The item was not consumed.");
	}
	else if (action == MenuAction_End)
	{
		delete menu;
	}
	return 0;
}

/** Applied consume. False = refund. */
bool Buddy_Apply(int client, int buddy, const char[] eventId)
{
	if (!g_bApi || Buddy_OwnerOf(client) != 0 || !Buddy_CanPick(client, buddy)
		|| !TitanAPI_GetSteamId64(buddy, s_Buddy[client].steamId, sizeof(s_Buddy[].steamId)))
	{
		LogMessage("Buddy Bond: %L could not be bonded and gets the item back", client);
		return false;
	}
	s_Buddy[client].buddy = GetClientUserId(buddy);
	strcopy(s_Buddy[client].eventId, sizeof(s_Buddy[].eventId), eventId);
	s_Buddy[client].near = false;
	s_Buddy[client].sentAt = GetGameTime() - BUDDY_GAP;
	if (s_hBuddyTimer == null)
	{
		s_hBuddyTimer = CreateTimer(BUDDY_TICK, Timer_Buddy, _, TIMER_REPEAT | TIMER_FLAG_NO_MAPCHANGE);
	}
	char name[TITAN_CHAT_NAME_BYTES], other[TITAN_CHAT_NAME_BYTES];
	TitanChat_StyledName(client, name, sizeof(name));
	TitanChat_StyledName(buddy, other, sizeof(other));
	Titan_PrintPlainAll("%s and %s\x01 are in a \x07008EC1Buddy Bond\x01: more XP for both while they stay close together!", name, other);
	Titan_PrintNamed(buddy, "\x01%s\x01 picked you. Until the map ends you both earn 25%% more XP while you are close to each other.", name);
	LogMessage("Buddy Bond: %L and %L", client, buddy);
	Buddy_Check(client);
	return true;
}

public Action Timer_Buddy(Handle timer)
{
	bool any = false;
	for (int client = 1; client <= MaxClients; client++)
	{
		if (s_Buddy[client].buddy != 0)
		{
			Buddy_Check(client);
			any = true;
		}
	}
	if (!any)
	{
		s_hBuddyTimer = null;
		return Plugin_Stop;
	}
	return Plugin_Continue;
}

static bool Buddy_AreNear(int client, int buddy)
{
	if (!IsPlayerAlive(client) || !IsPlayerAlive(buddy) || GetClientTeam(client) < 2 || GetClientTeam(client) != GetClientTeam(buddy))
	{
		return false;
	}
	float a[3], b[3];
	GetClientAbsOrigin(client, a);
	GetClientAbsOrigin(buddy, b);
	return GetVectorDistance(a, b) <= BUDDY_RANGE;
}

/** Tell the site when the two came together or went apart, and that they still are. */
static void Buddy_Check(int client)
{
	int buddy = GetClientOfUserId(s_Buddy[client].buddy);
	if (!Cons_IsHuman(client) || !Cons_IsHuman(buddy))
	{
		return; // on their way out: Buddy_ResetClient ends it
	}
	bool near = Buddy_AreNear(client, buddy);
	float since = GetGameTime() - s_Buddy[client].sentAt;
	bool changed = near != s_Buddy[client].near;
	if ((!changed || since < BUDDY_GAP) && (changed || !near || since < BUDDY_REFRESH))
	{
		return;
	}
	if (!Buddy_Send(client, near))
	{
		return; // the next tick tries again
	}
	if (changed)
	{
		Titan_PrintHint(client, near ? "Buddy Bond: %N is close, +25%% XP" : "Buddy Bond: %N is too far away, no extra XP", buddy);
		Titan_PrintHint(buddy, near ? "Buddy Bond: %N is close, +25%% XP" : "Buddy Bond: %N is too far away, no extra XP", client);
		LogMessage("Buddy Bond: %L and %L are %s", client, buddy, near ? "together" : "apart");
	}
}

static bool Buddy_Send(int client, bool near)
{
	if (!g_bApi)
	{
		return false;
	}
	JSONObject payload = new JSONObject();
	payload.SetString("consumeEventId", s_Buddy[client].eventId);
	payload.SetString("buddySteamId", s_Buddy[client].steamId);
	payload.SetBool("near", near);
	bool queued = TitanAPI_Emit(client, TITAN_EV_STORE_BUDDY, payload, TITAN_EV_STORE_BUDDY_FLAGS);
	delete payload;
	if (queued)
	{
		s_Buddy[client].near = near;
		s_Buddy[client].sentAt = GetGameTime();
	}
	return queued;
}

/** The site's answer to a report. */
void Buddy_OnResult(const char[] steamId64, TitanEventStatus status, const char[] code)
{
	if (status != TitanEvent_Rejected)
	{
		return;
	}
	int client = g_bApi ? TitanAPI_FindClientBySteamId64(steamId64) : 0;
	if (client == 0 || s_Buddy[client].buddy == 0)
	{
		return;
	}
	LogMessage("Buddy Bond: the report of %L was refused: %s", client, code);
	if (StrContains(code, "BUDDY_") == 0)
	{
		Buddy_End(client, "the site does not know it or it ran out");
		return;
	}
	s_Buddy[client].near = false; // told again at the next tick after the gap
}

/** End the bond of this user and tell who is still here. */
static void Buddy_End(int client, const char[] reason)
{
	int buddy = GetClientOfUserId(s_Buddy[client].buddy);
	s_Buddy[client].buddy = 0;
	if (Cons_IsHuman(client))
	{
		Titan_PrintPlain(client, "Your \x07008EC1Buddy Bond\x01 is over.");
	}
	if (Cons_IsHuman(buddy))
	{
		Titan_PrintPlain(buddy, "Your \x07008EC1Buddy Bond\x01 is over.");
	}
	LogMessage("Buddy Bond: over for slot %d (%s)", client, reason);
}

/** One of the two leaves. The site stops counting it when the reports stop. */
void Buddy_ResetClient(int client)
{
	if (!IsClientConnected(client))
	{
		s_Buddy[client].buddy = 0;
		return;
	}
	int owner = Buddy_OwnerOf(client);
	if (owner != 0)
	{
		Buddy_End(owner, "one of the two left");
	}
}

/** TIMER_FLAG_NO_MAPCHANGE closes the timer. */
void Buddy_OnMapEnd()
{
	s_hBuddyTimer = null;
	for (int client = 1; client <= MaxClients; client++)
	{
		if (s_Buddy[client].buddy != 0)
		{
			Buddy_End(client, "the map ended");
		}
	}
}
