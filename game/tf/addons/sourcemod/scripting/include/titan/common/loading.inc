// The "loading" panel with moving dots, shown while a menu waits for titan-api
// (legacy titan/function/loading.sp, titantf/titan#1703).
//   Ask:    Titan_ShowLoading before the request, then Titan_LoadingRetry with
//           the function that asks again (reads only, never a purchase).
//   Answer: `if (!Titan_HideLoading(client)) return;` before the menu.
//   Error:  Titan_LoadingFailed after it: the reason with Retry and Cancel.
//   Player data that titan-api still loads: Titan_LoadingUntil.
// The first frame waits TITAN_LOADING_FIRST, so an answer titan-api has in
// memory (next frame) opens the menu without a flash of dots.
// A wait ends for good when the player cancels it, opens another menu, or a
// vote or the class menu comes up: Titan_HideLoading is false then, so a late
// answer never covers what the player is looking at.
// Styles: dots, slash (ASCII plus an em dash) and braille (U+2800 block, #101).
// Braille glyphs are missing from the fonts some TF2 clients draw menus with (they
// would show as boxes), so TitanLoading_Braille draws the slash frames unless the
// server sets titan_loading_braille 1. The site's spinner has the same frames.
#if defined _titan_loading_included
 #endinput
#endif
#define _titan_loading_included

#define TITAN_LOADING_FRAME   0.2
/** Nothing is drawn before this: an answer from memory comes sooner. */
#define TITAN_LOADING_FIRST   0.1
/** Slow answer: say so and offer "Retry" and "Cancel" after this many seconds. */
#define TITAN_LOADING_CANCEL  6.5
/** Nobody answered: show the failure (or take the panel away when there is nothing to retry). */
#define TITAN_LOADING_LIMIT   35.0
/** How long the failure panel stays. */
#define TITAN_LOADING_FAILED  30
#define TITAN_LOADING_RETRY   1
#define TITAN_LOADING_KEY     10

enum TitanLoadingStyle
{
	TitanLoading_Dots = 0,
	TitanLoading_Slash,
	/** Braille spinner; the slash frames while titan_loading_braille is 0. */
	TitanLoading_Braille
}

/** Ask again, or open the menu (Titan_LoadingRetry, Titan_LoadingUntil). */
typedef TitanLoadingOpen = function void (int client, any data);
/** True once the data is there (Titan_LoadingUntil). */
typedef TitanLoadingReady = function bool (int client);

enum struct TitanLoadingState
{
	Handle timer;
	char text[64];
	TitanLoadingStyle style;
	int frame;
	bool sending;
	int waiting;    // userid whose wait is still wanted, 0 = answered, cancelled or covered
	any data;
	bool asks;      // `retry` is set (Titan_LoadingRetry)
	Function retry; // TitanLoadingOpen
	bool polls;     // `ready` and `open` are set (Titan_LoadingUntil)
	Function ready; // TitanLoadingReady
	Function open;  // TitanLoadingOpen
}

static TitanLoadingState s_TitanLoading[MAXPLAYERS + 1];
static ConVar s_TitanLoadingBraille;
static bool s_bTitanLoadingHooked;

/**
 * The braille frames only where the server says the clients can draw them.
 * Every plugin with this include asks for the same cvar; the first one makes it.
 */
static stock bool Titan_LoadingBrailleOn()
{
	if (s_TitanLoadingBraille == null)
	{
		s_TitanLoadingBraille = CreateConVar("titan_loading_braille", "0",
			"1: loading panels that ask for the braille spinner draw it. 0: they draw / — \\ | (some TF2 menu fonts have no braille).",
			_, true, 0.0, true, 1.0);
	}
	return s_TitanLoadingBraille.BoolValue;
}

/** Show the animation until Titan_HideLoading, another menu, or the limit. */
stock void Titan_ShowLoading(int client, const char[] text = "", TitanLoadingStyle style = TitanLoading_Dots)
{
	if (client < 1 || client > MaxClients)
	{
		return; // the server console
	}
	Titan_ResetLoading(client);
	if (!IsClientInGame(client) || IsFakeClient(client))
	{
		return;
	}
	Titan_HookLoading();
	s_TitanLoading[client].frame = 0;
	s_TitanLoading[client].style = style;
	s_TitanLoading[client].waiting = GetClientUserId(client);
	strcopy(s_TitanLoading[client].text, sizeof(TitanLoadingState::text), text);
	s_TitanLoading[client].timer = CreateTimer(TITAN_LOADING_FIRST, Timer_TitanLoadingFirst, GetClientUserId(client));
}

/** Right after Titan_ShowLoading: `retry` asks again when the answer is slow or failed. */
stock void Titan_LoadingRetry(int client, TitanLoadingOpen retry, any data = 0)
{
	if (client >= 1 && client <= MaxClients)
	{
		s_TitanLoading[client].asks = true;
		s_TitanLoading[client].retry = retry;
		s_TitanLoading[client].data = data;
	}
}

/**
 * `open` now when `ready`, else the animation until it is. For player data that
 * titan-api is still loading: nobody types the command a second time.
 */
stock void Titan_LoadingUntil(int client, TitanLoadingReady ready, TitanLoadingOpen open, any data = 0, const char[] text = "")
{
	if (client < 1 || client > MaxClients || !IsClientInGame(client))
	{
		return;
	}
	if (Titan_LoadingIsReady(client, ready))
	{
		Titan_ResetLoading(client);
		Titan_LoadingCall(client, open, data);
		return;
	}
	Titan_ShowLoading(client, text);
	s_TitanLoading[client].data = data;
	s_TitanLoading[client].polls = true;
	s_TitanLoading[client].ready = ready;
	s_TitanLoading[client].open = open;
}

/**
 * Stop the animation. False when no menu may open: the player cancelled the
 * wait, is looking at something else by now, or is not in the game (map change).
 * One Titan_ShowLoading is answered once.
 */
stock bool Titan_HideLoading(int client)
{
	if (client < 1 || client > MaxClients)
	{
		return false;
	}
	bool wanted = IsClientInGame(client) && s_TitanLoading[client].waiting == GetClientUserId(client);
	Titan_StopLoading(client);
	s_TitanLoading[client].waiting = 0;
	return wanted;
}

/** Forget the last wait and its "Cancel": for a menu that opens without a request. */
stock void Titan_ResetLoading(int client)
{
	Titan_StopLoading(client);
	s_TitanLoading[client].waiting = 0;
	s_TitanLoading[client].asks = false;
	s_TitanLoading[client].polls = false;
}

/** The answer was an error: `reason` with Retry (when Titan_LoadingRetry set one) and Cancel. */
stock void Titan_LoadingFailed(int client, const char[] reason)
{
	if (client < 1 || client > MaxClients || !IsClientInGame(client) || IsFakeClient(client))
	{
		return;
	}
	Titan_StopLoading(client);
	Panel panel = new Panel();
	panel.DrawText(reason);
	panel.DrawText(" ");
	if (Titan_LoadingCanRetry(client))
	{
		panel.CurrentKey = TITAN_LOADING_RETRY;
		panel.DrawItem("Retry");
	}
	panel.CurrentKey = TITAN_LOADING_KEY;
	panel.DrawItem("Cancel", ITEMDRAW_CONTROL);
	s_TitanLoading[client].sending = true;
	panel.Send(client, Panel_TitanLoadingFailed, TITAN_LOADING_FAILED);
	s_TitanLoading[client].sending = false;
	delete panel;
}

static stock void Titan_StopLoading(int client)
{
	delete s_TitanLoading[client].timer;
}

/** Another menu, a vote or the class menu has the screen: a late answer stays away. */
static stock void Titan_CoverLoading(int client)
{
	Titan_StopLoading(client);
	s_TitanLoading[client].waiting = 0;
}

/** Votes of the game and of NativeVotes, and the class menu, are not SourceMod menus: listen for them. */
static stock void Titan_HookLoading()
{
	if (s_bTitanLoadingHooked)
	{
		return;
	}
	s_bTitanLoadingHooked = true;
	AddCommandListener(Listener_TitanLoadingClassMenu, "menuopen"); // the client reports its class and team menus
	UserMsg vote = GetUserMessageId("VoteStart");
	if (vote != INVALID_MESSAGE_ID)
	{
		HookUserMessage(vote, Hook_TitanLoadingVote);
	}
}

static stock Action Listener_TitanLoadingClassMenu(int client, const char[] command, int argc)
{
	if (client >= 1 && client <= MaxClients)
	{
		Titan_CoverLoading(client);
	}
	return Plugin_Continue;
}

static stock Action Hook_TitanLoadingVote(UserMsg id, BfRead msg, const int[] players, int count, bool reliable, bool init)
{
	for (int i = 0; i < count; i++)
	{
		Titan_CoverLoading(players[i]);
	}
	return Plugin_Continue;
}

static stock void Titan_LoadingCall(int client, Function fn, any data)
{
	Call_StartFunction(null, fn);
	Call_PushCell(client);
	Call_PushCell(data);
	Call_Finish();
}

static stock bool Titan_LoadingIsReady(int client, Function ready)
{
	bool result;
	Call_StartFunction(null, ready);
	Call_PushCell(client);
	Call_Finish(result);
	return result;
}

static stock bool Titan_LoadingIsSlow(int client)
{
	return s_TitanLoading[client].frame * TITAN_LOADING_FRAME >= TITAN_LOADING_CANCEL;
}

/** A wait for player data retries by waiting again. */
static stock bool Titan_LoadingCanRetry(int client)
{
	return s_TitanLoading[client].asks || s_TitanLoading[client].polls;
}

static stock void Titan_LoadingAgain(int client)
{
	Titan_StopLoading(client);
	any data = s_TitanLoading[client].data;
	if (s_TitanLoading[client].asks)
	{
		Titan_LoadingCall(client, s_TitanLoading[client].retry, data);
		return;
	}
	Function ready = s_TitanLoading[client].ready;
	Function open = s_TitanLoading[client].open;
	if (Titan_LoadingIsReady(client, ready))
	{
		Titan_ResetLoading(client);
		Titan_LoadingCall(client, open, data);
		return;
	}
	char text[64];
	strcopy(text, sizeof(text), s_TitanLoading[client].text);
	Titan_ShowLoading(client, text);
	s_TitanLoading[client].data = data;
	s_TitanLoading[client].polls = true;
	s_TitanLoading[client].ready = ready;
	s_TitanLoading[client].open = open;
}

static stock void Titan_DrawLoading(int client)
{
	static const char slash[][] = { "/", "—", "\\", "|" };
	static const char dots[][] = { ".", "..", "...", "....", "....." };
	static const char braille[][] = { "⠋", "⠙", "⠹", "⠸", "⠼", "⠴", "⠦", "⠧", "⠇", "⠏" };
	int frame = s_TitanLoading[client].frame;
	char line[96];
	if (s_TitanLoading[client].text[0] != '\0')
	{
		FormatEx(line, sizeof(line), "%s\n", s_TitanLoading[client].text);
	}
	switch (s_TitanLoading[client].style)
	{
		case TitanLoading_Braille:
		{
			StrCat(line, sizeof(line), Titan_LoadingBrailleOn()
				? braille[frame % sizeof(braille)] : slash[frame % sizeof(slash)]);
		}
		case TitanLoading_Slash:
		{
			StrCat(line, sizeof(line), slash[frame % sizeof(slash)]);
		}
		default:
		{
			StrCat(line, sizeof(line), dots[frame % sizeof(dots)]);
		}
	}

	Panel panel = new Panel();
	panel.DrawText(line);
	if (Titan_LoadingIsSlow(client))
	{
		panel.DrawText("This is taking longer than usual.");
		if (Titan_LoadingCanRetry(client))
		{
			panel.CurrentKey = TITAN_LOADING_RETRY;
			panel.DrawItem("Retry");
		}
		panel.CurrentKey = TITAN_LOADING_KEY;
		panel.DrawItem("Cancel");
	}
	// Our own next frame also interrupts the panel: `sending` tells the two apart.
	s_TitanLoading[client].sending = true;
	panel.Send(client, Panel_TitanLoading, 1);
	s_TitanLoading[client].sending = false;
	delete panel;
}

/** The player this timer draws for, or 0 after forgetting it (left or map change: the slot may be in use again). */
static stock int Titan_LoadingClient(Handle timer, int userid)
{
	int client = GetClientOfUserId(userid);
	if (client != 0 && IsClientInGame(client))
	{
		return client;
	}
	for (int i = 1; i <= MaxClients; i++)
	{
		if (s_TitanLoading[i].timer == timer)
		{
			s_TitanLoading[i].timer = null;
		}
	}
	return 0;
}

static stock Action Timer_TitanLoadingFirst(Handle timer, any userid)
{
	int client = Titan_LoadingClient(timer, userid);
	if (client != 0)
	{
		s_TitanLoading[client].timer = CreateTimer(TITAN_LOADING_FRAME, Timer_TitanLoading, userid, TIMER_REPEAT);
		Titan_DrawLoading(client);
	}
	return Plugin_Stop;
}

static stock Action Timer_TitanLoading(Handle timer, any userid)
{
	int client = Titan_LoadingClient(timer, userid);
	if (client == 0)
	{
		return Plugin_Stop;
	}
	if (s_TitanLoading[client].polls && Titan_LoadingIsReady(client, s_TitanLoading[client].ready))
	{
		Function open = s_TitanLoading[client].open;
		any data = s_TitanLoading[client].data;
		s_TitanLoading[client].timer = null; // this timer ends itself
		Titan_ResetLoading(client);
		Titan_LoadingCall(client, open, data);
		return Plugin_Stop;
	}
	s_TitanLoading[client].frame++;
	if (s_TitanLoading[client].frame * TITAN_LOADING_FRAME >= TITAN_LOADING_LIMIT)
	{
		s_TitanLoading[client].timer = null;
		if (Titan_LoadingCanRetry(client))
		{
			// `waiting` stays: an answer that still comes replaces this panel.
			Titan_LoadingFailed(client, "titan.tf did not answer in time.");
		}
		return Plugin_Stop;
	}
	Titan_DrawLoading(client);
	return Plugin_Continue;
}

static stock int Panel_TitanLoading(Menu menu, MenuAction action, int client, int param)
{
	if (s_TitanLoading[client].timer == null)
	{
		return 0; // the last frame stays up for a second: its keys mean nothing now
	}
	if (action == MenuAction_Select && Titan_LoadingIsSlow(client))
	{
		if (param == TITAN_LOADING_KEY)
		{
			Titan_CoverLoading(client);
		}
		else if (param == TITAN_LOADING_RETRY && Titan_LoadingCanRetry(client))
		{
			Titan_LoadingAgain(client);
		}
	}
	else if (action == MenuAction_Cancel && param == MenuCancel_Interrupted && !s_TitanLoading[client].sending)
	{
		Titan_CoverLoading(client); // another menu took the screen
	}
	return 0;
}

static stock int Panel_TitanLoadingFailed(Menu menu, MenuAction action, int client, int param)
{
	if (action == MenuAction_Select && param == TITAN_LOADING_RETRY && Titan_LoadingCanRetry(client))
	{
		Titan_LoadingAgain(client);
	}
	else if (action == MenuAction_Select || (action == MenuAction_Cancel && !s_TitanLoading[client].sending))
	{
		s_TitanLoading[client].waiting = 0;
	}
	return 0;
}
