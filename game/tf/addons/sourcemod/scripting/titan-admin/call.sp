// titan-admin: `!calladmin` / `!call` (#1875). A player picks who it is about
// and a reason, and staff get it on Discord: titan-api posts it to
// `POST /server/staff-call`, which keeps it as a player report and answers what
// really became of it. Staff who play on this server read it in chat too.
//
// The functions are StaffCall_*: Call_Finish and its kin are natives of SourceMod.
//
// The website decides how long a player waits and that one player gets one
// alert. The same numbers are kept here only for a server that can not reach it
// (or has no rights for it): then staff in game are told, and nobody else.
//
// A post, not an event: a call that arrives after an hour helps nobody, and the
// caller has to read the truth now. LogMessage, not LogAction: a call is not a
// staff action (log.sp).

#define CALL_ROUTE "/server/staff-call"
#define CALL_PAGE "titan.tf/support/report"
// STAFF_CALL_* of packages/game-contract/src/domains/server-staff-call.ts.
#define CALL_WAIT 180
#define CALL_TARGET_WAIT 600
#define CALL_MIN_REASON 3
#define CALL_REASON_LEN 201
// How long a player has to type a reason of their own.
#define CALL_TYPE_TIME 120
#define CALL_OWN_REASON "own"
// Longer than titan-api waits; an answer lost in a plugin reload blocks nobody for good.
#define CALL_SEND_TIME 30

static const char CALL_REASONS[][] = {
	"Cheating",
	"Harassment or hate speech",
	"Chat or mic spam",
	"Griefing or stalling",
	"Exploiting a bug",
	"Scamming",
	"Inappropriate name or spray"
};

// Who the player picked in the menu (userid, 0 = nobody).
static int g_iCallTarget[MAXPLAYERS + 1];
// Until when `!call <text>` is the reason for that player (0 = no).
static int g_iCallTyping[MAXPLAYERS + 1];
// Until when a call of this player waits for its answer (0 = none on its way).
static int g_iCallSending[MAXPLAYERS + 1];
// "by:<account>" and "for:<account>" -> until when. By account: a reconnect keeps it.
static StringMap g_hCallWaits;

void StaffCall_Init()
{
	g_hCallWaits = new StringMap();
	RegConsoleCmd("sm_calladmin", Command_Call, "Call staff to this server about a player");
	RegConsoleCmd("sm_call", Command_Call, "Call staff to this server about a player");
}

void StaffCall_Reset(int client)
{
	g_iCallTarget[client] = 0;
	g_iCallTyping[client] = 0;
	g_iCallSending[client] = 0;
}

/* --------------------------------- command --------------------------------- */

public Action Command_Call(int client, int args)
{
	if (!Admin_IsHuman(client))
	{
		ReplyToCommand(client, "%sCall staff in game.", TITAN_CHAT_TAG);
		return Plugin_Handled;
	}
	char reason[CALL_REASON_LEN];
	if (args > 0 && g_iCallTyping[client] > GetTime())
	{
		GetCmdArgString(reason, sizeof(reason));
		StripQuotes(reason);
		StaffCall_FromMenu(client, reason);
		return Plugin_Handled;
	}
	g_iCallTyping[client] = 0;
	if (!StaffCall_MayCall(client))
	{
		return Plugin_Handled;
	}
	if (args < 1)
	{
		StaffCall_ShowPlayers(client);
		return Plugin_Handled;
	}
	char pattern[MAX_NAME_LENGTH], name[MAX_TARGET_LENGTH], arg[128];
	GetCmdArg(1, pattern, sizeof(pattern));
	bool ml;
	int targets[1];
	// Staff can be called for as well, so immunity does not count here.
	int count = ProcessTargetString(pattern, client, targets, sizeof(targets), COMMAND_FILTER_NO_MULTI | COMMAND_FILTER_NO_BOTS | COMMAND_FILTER_NO_IMMUNITY, name, sizeof(name), ml);
	if (count <= 0)
	{
		ReplyToTargetError(client, count);
		PrintToChat(client, "%sType !call alone to pick the player from a list.", TITAN_CHAT_TAG);
		return Plugin_Handled;
	}
	if (args == 1)
	{
		g_iCallTarget[client] = GetClientUserId(targets[0]);
		StaffCall_ShowReasons(client);
		return Plugin_Handled;
	}
	for (int i = 2; i <= args; i++)
	{
		GetCmdArg(i, arg, sizeof(arg));
		if (i > 2)
		{
			StrCat(reason, sizeof(reason), " ");
		}
		StrCat(reason, sizeof(reason), arg);
	}
	StaffCall_Send(client, targets[0], reason);
	return Plugin_Handled;
}

/** False (and the player is told) while a call is on its way or the last one is too fresh. */
static bool StaffCall_MayCall(int client)
{
	if (g_iCallSending[client] > GetTime())
	{
		PrintToChat(client, "%sYour call is being sent.", TITAN_CHAT_TAG);
		return false;
	}
	int left = StaffCall_Wait("by", GetSteamAccountID(client));
	if (left > 0)
	{
		PrintToChat(client, "%sYou just called staff. You can call again in %d seconds.", TITAN_CHAT_TAG, left);
		return false;
	}
	return true;
}

/* ---------------------------------- menus ---------------------------------- */

static void StaffCall_ShowPlayers(int client)
{
	Menu menu = new Menu(StaffCall_PlayerMenu);
	Titan_MenuTitle(menu, "Call staff\nWho is it about?");
	char userid[12], name[MAX_NAME_LENGTH];
	// Admin_IsHuman leaves out bots, SourceTV and the robots of MvM.
	for (int target = 1; target <= MaxClients; target++)
	{
		if (target != client && Admin_IsHuman(target))
		{
			IntToString(GetClientUserId(target), userid, sizeof(userid));
			GetClientName(target, name, sizeof(name));
			menu.AddItem(userid, name);
		}
	}
	if (menu.ItemCount == 0)
	{
		delete menu;
		PrintToChat(client, "%sThere is no other player here to call staff about.", TITAN_CHAT_TAG);
		PrintToChat(client, "%sReport a player who left on %s", TITAN_CHAT_TAG, CALL_PAGE);
		return;
	}
	menu.Display(client, MENU_TIME_FOREVER);
}

public int StaffCall_PlayerMenu(Menu menu, MenuAction action, int client, int item)
{
	if (action == MenuAction_End)
	{
		delete menu;
	}
	else if (action == MenuAction_Select)
	{
		char userid[12];
		menu.GetItem(item, userid, sizeof(userid));
		g_iCallTarget[client] = StringToInt(userid);
		StaffCall_ShowReasons(client);
	}
	return 0;
}

static void StaffCall_ShowReasons(int client)
{
	int target = StaffCall_MenuTarget(client);
	if (target == 0)
	{
		return;
	}
	Menu menu = new Menu(StaffCall_ReasonMenu);
	Titan_MenuTitle(menu, "Call staff -> %N\nWhat is wrong?", target);
	for (int i = 0; i < sizeof(CALL_REASONS); i++)
	{
		menu.AddItem(CALL_REASONS[i], CALL_REASONS[i]);
	}
	menu.AddItem(CALL_OWN_REASON, "Type my own reason");
	menu.ExitBackButton = true;
	menu.Display(client, MENU_TIME_FOREVER);
}

public int StaffCall_ReasonMenu(Menu menu, MenuAction action, int client, int item)
{
	if (action == MenuAction_End)
	{
		delete menu;
	}
	else if (action == MenuAction_Cancel)
	{
		if (item == MenuCancel_ExitBack && Admin_IsHuman(client))
		{
			StaffCall_ShowPlayers(client);
		}
	}
	else if (action == MenuAction_Select)
	{
		char reason[64];
		menu.GetItem(item, reason, sizeof(reason));
		if (!StrEqual(reason, CALL_OWN_REASON))
		{
			StaffCall_FromMenu(client, reason);
			return 0;
		}
		int target = StaffCall_MenuTarget(client);
		if (target != 0)
		{
			g_iCallTyping[client] = GetTime() + CALL_TYPE_TIME;
			// With a slash the line stays out of the chat.
			PrintToChat(client, "%sType /call and your reason about %N, for example: /call blocks the door", TITAN_CHAT_TAG, target);
		}
	}
	return 0;
}

/** Send the call about the player picked in the menu. */
static void StaffCall_FromMenu(int client, const char[] reason)
{
	// Checked again: the player may have left since.
	int target = StaffCall_MenuTarget(client);
	if (target != 0 && StaffCall_MayCall(client))
	{
		StaffCall_Send(client, target, reason);
	}
}

/** The player picked in the menu while they are here, else 0 (the caller is told). */
static int StaffCall_MenuTarget(int client)
{
	int target = GetClientOfUserId(g_iCallTarget[client]);
	if (!Admin_IsHuman(target))
	{
		g_iCallTarget[client] = 0;
		g_iCallTyping[client] = 0;
		PrintToChat(client, "%sThat player left the server. Report them on %s", TITAN_CHAT_TAG, CALL_PAGE);
		return 0;
	}
	return target;
}

/* ----------------------------------- call ---------------------------------- */

static void StaffCall_Send(int client, int target, const char[] reason)
{
	if (client == target)
	{
		PrintToChat(client, "%sYou can not call staff about yourself. For help: titan.tf/tickets/new", TITAN_CHAT_TAG);
		return;
	}
	char text[CALL_REASON_LEN], name[MAX_NAME_LENGTH], targetName[MAX_NAME_LENGTH];
	strcopy(text, sizeof(text), reason);
	IpBans_Redact(text, sizeof(text));
	TrimString(text);
	if (strlen(text) < CALL_MIN_REASON)
	{
		PrintToChat(client, "%sGive a reason of at least %d characters.", TITAN_CHAT_TAG, CALL_MIN_REASON);
		return;
	}
	g_iCallTarget[client] = 0;
	g_iCallTyping[client] = 0;
	GetClientName(client, name, sizeof(name));
	GetClientName(target, targetName, sizeof(targetName));
	LogMessage("\"%L\" called staff about \"%L\" (reason \"%s\")", client, target, text);

	DataPack pack = new DataPack();
	pack.WriteCell(GetClientUserId(client));
	pack.WriteCell(GetSteamAccountID(client));
	pack.WriteCell(GetClientUserId(target));
	pack.WriteCell(GetSteamAccountID(target));
	pack.WriteString(name);
	pack.WriteString(targetName);
	pack.WriteString(text);

	char steamId[32], targetSteamId[32], map[PLATFORM_MAX_PATH];
	// Only official servers may post it (Admin_CanEmit).
	if (Admin_CanEmit() && GetFeatureStatus(FeatureType_Native, "TitanAPI_Post") == FeatureStatus_Available
		&& TitanAPI_GetSteamId64(client, steamId, sizeof(steamId))
		&& TitanAPI_GetSteamId64(target, targetSteamId, sizeof(targetSteamId)))
	{
		GetCurrentMap(map, sizeof(map));
		JSONObject body = new JSONObject();
		body.SetString("callerName", name);
		body.SetString("callerSteamId", steamId);
		body.SetString("map", map);
		body.SetString("reason", text);
		body.SetString("targetName", targetName);
		body.SetString("targetSteamId", targetSteamId);
		g_iCallSending[client] = GetTime() + CALL_SEND_TIME;
		TitanAPI_Post(CALL_ROUTE, body, StaffCall_OnAnswer, pack);
		delete body;
	}
	else
	{
		StaffCall_Finish(pack, "", 0, 0);
	}
}

public void StaffCall_OnAnswer(int status, JSON body, const char[] error, any data)
{
	char result[16];
	int report, wait;
	if (status == 200 && body != null)
	{
		JSONObject answer = view_as<JSONObject>(body);
		answer.GetString("result", result, sizeof(result));
		wait = answer.GetInt("waitSeconds");
		if (!answer.IsNull("report"))
		{
			report = answer.GetInt("report");
		}
	}
	else
	{
		LogMessage("staff call not taken by the website: HTTP %d %s", status, error);
	}
	StaffCall_Finish(view_as<DataPack>(data), result, report, wait);
}

/** Tell staff in game and the caller. `result` "" = the website did not take the call. */
static void StaffCall_Finish(DataPack pack, const char[] result, int report, int wait)
{
	char name[MAX_NAME_LENGTH], targetName[MAX_NAME_LENGTH], reason[CALL_REASON_LEN];
	pack.Reset();
	int client = GetClientOfUserId(pack.ReadCell());
	int account = pack.ReadCell();
	int targetId = pack.ReadCell();
	int targetAccount = pack.ReadCell();
	pack.ReadString(name, sizeof(name));
	pack.ReadString(targetName, sizeof(targetName));
	pack.ReadString(reason, sizeof(reason));
	delete pack;

	bool here = Admin_IsHuman(client);
	if (here)
	{
		g_iCallSending[client] = 0;
	}
	if (StrEqual(result, "wait"))
	{
		if (here)
		{
			PrintToChat(client, "%sYou just called staff. You can call again in %d seconds.", TITAN_CHAT_TAG, wait);
		}
		return;
	}
	if (StrEqual(result, "duplicate") || (result[0] == '\0' && StaffCall_Wait("for", targetAccount) > 0))
	{
		if (here)
		{
			PrintToChat(client, "%sStaff already have a call about %s. No need to call again.", TITAN_CHAT_TAG, targetName);
		}
		return;
	}
	int told = StaffCall_TellStaff(client, targetId, name, targetName, reason);
	if (told > 0)
	{
		// Staff read it: also when Discord failed, the same player does not call at once again.
		StaffCall_SetWait("by", account, CALL_WAIT);
		if (result[0] == '\0')
		{
			StaffCall_SetWait("for", targetAccount, CALL_TARGET_WAIT);
		}
	}
	if (here)
	{
		StaffCall_Answer(client, targetName, result, report, told);
	}
}

/** What the caller reads: only what really happened. */
static void StaffCall_Answer(int client, const char[] targetName, const char[] result, int report, int told)
{
	if (StrEqual(result, "sent"))
	{
		PrintToChat(client, "%sStaff got your call about %s on Discord. Thank you.", TITAN_CHAT_TAG, targetName);
	}
	else if (StrEqual(result, "queued"))
	{
		PrintToChat(client, "%sYour call about %s is saved as report #%d. Discord did not take it yet: we try again for 15 minutes.", TITAN_CHAT_TAG, targetName, report);
	}
	else if (result[0] != '\0')
	{
		PrintToChat(client, "%sDiscord did not take your call about %s. It is saved as report #%d for staff.", TITAN_CHAT_TAG, targetName, report);
		PrintToChat(client, "%sAdd proof on titan.tf/tickets/%d, or report the player on %s", TITAN_CHAT_TAG, report, CALL_PAGE);
	}
	else
	{
		PrintToChat(client, "%sYour call about %s could not be sent to staff on Discord.", TITAN_CHAT_TAG, targetName);
		PrintToChat(client, "%sReport the player on %s", TITAN_CHAT_TAG, CALL_PAGE);
	}
	if (told > 0)
	{
		PrintToChat(client, "%sStaff on this server who got your call: %d.", TITAN_CHAT_TAG, told);
	}
	else
	{
		PrintToChat(client, "%sThere was no staff on this server to tell.", TITAN_CHAT_TAG);
	}
}

/** Print the call to the staff in game, not to the caller or the player it is about. */
static int StaffCall_TellStaff(int caller, int targetId, const char[] name, const char[] targetName, const char[] reason)
{
	int told;
	int target = GetClientOfUserId(targetId);
	for (int client = 1; client <= MaxClients; client++)
	{
		if (client == caller || client == target || !Admin_IsHuman(client) || (GetUserFlagBits(client) & (ADMFLAG_GENERIC | ADMFLAG_ROOT)) == 0)
		{
			continue;
		}
		// Two lines: names and reason together can be longer than one chat line.
		PrintToChat(client, "%s%s calls staff about %s (#%d)%s", TITAN_CHAT_TAG, name, targetName, targetId, target == 0 ? ", who left" : "");
		PrintToChat(client, "%sReason: %s", TITAN_CHAT_TAG, reason);
		told++;
	}
	return told;
}

/* ---------------------------------- waits ---------------------------------- */

static void StaffCall_SetWait(const char[] kind, int account, int seconds)
{
	char key[24];
	FormatEx(key, sizeof(key), "%s:%d", kind, account);
	g_hCallWaits.SetValue(key, GetTime() + seconds);
}

/** Seconds left of a wait, 0 when there is none. */
static int StaffCall_Wait(const char[] kind, int account)
{
	char key[24];
	int until;
	FormatEx(key, sizeof(key), "%s:%d", kind, account);
	if (!g_hCallWaits.GetValue(key, until))
	{
		return 0;
	}
	int left = until - GetTime();
	if (left <= 0)
	{
		g_hCallWaits.Remove(key);
		return 0;
	}
	return left;
}
