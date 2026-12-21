// The "loading" panel with moving dots, shown while a menu waits for titan-api
// (legacy titan/function/loading.sp). Ask: Titan_ShowLoading before the request.
// Answer: `if (!Titan_HideLoading(client)) return;` before the menu or the error.
// Styles: dots, slash (ASCII plus an em dash) and braille (U+2800 block, #101).
// Braille glyphs are missing from the fonts some TF2 clients draw menus with (they
// would show as boxes), so TitanLoading_Braille draws the slash frames unless the
// server sets titan_loading_braille 1. The site's spinner has the same frames.
#if defined _titan_loading_included
 #endinput
#endif
#define _titan_loading_included

#define TITAN_LOADING_FRAME   0.2
/** Slow answer: offer "Cancel" after this many seconds. */
#define TITAN_LOADING_CANCEL  6.5
/** Nobody answered: take the panel away. */
#define TITAN_LOADING_LIMIT   35.0
#define TITAN_LOADING_KEY     10

enum TitanLoadingStyle
{
	TitanLoading_Dots = 0,
	TitanLoading_Slash,
	/** Braille spinner; the slash frames while titan_loading_braille is 0. */
	TitanLoading_Braille
}

enum struct TitanLoadingState
{
	Handle timer;
	char text[64];
	TitanLoadingStyle style;
	int frame;
	bool sending;
	int cancelledBy; // userid: the next player in this slot starts clean
}

static TitanLoadingState s_TitanLoading[MAXPLAYERS + 1];
static ConVar s_TitanLoadingBraille;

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
	s_TitanLoading[client].frame = 0;
	s_TitanLoading[client].style = style;
	strcopy(s_TitanLoading[client].text, sizeof(TitanLoadingState::text), text);
	s_TitanLoading[client].timer = CreateTimer(TITAN_LOADING_FRAME, Timer_TitanLoading, GetClientUserId(client), TIMER_REPEAT);
	Titan_DrawLoading(client);
}

/**
 * Stop the animation. False when no menu may open: the player cancelled the wait
 * (true for every open request, until the next Titan_ShowLoading) or is not in
 * the game (map change).
 */
stock bool Titan_HideLoading(int client)
{
	if (client < 1 || client > MaxClients)
	{
		return false;
	}
	Titan_StopLoading(client);
	return IsClientInGame(client) && s_TitanLoading[client].cancelledBy != GetClientUserId(client);
}

/** Forget the last wait and its "Cancel": for a menu that opens without a request. */
stock void Titan_ResetLoading(int client)
{
	Titan_StopLoading(client);
	s_TitanLoading[client].cancelledBy = 0;
}

static stock void Titan_StopLoading(int client)
{
	delete s_TitanLoading[client].timer;
}

static stock bool Titan_LoadingCanCancel(int client)
{
	return s_TitanLoading[client].frame * TITAN_LOADING_FRAME >= TITAN_LOADING_CANCEL;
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
	if (Titan_LoadingCanCancel(client))
	{
		panel.DrawText(" \n ");
		panel.CurrentKey = TITAN_LOADING_KEY;
		panel.DrawItem("Cancel");
	}
	// Our own next frame also interrupts the panel: `sending` tells the two apart.
	s_TitanLoading[client].sending = true;
	panel.Send(client, Panel_TitanLoading, 1);
	s_TitanLoading[client].sending = false;
	delete panel;
}

static stock Action Timer_TitanLoading(Handle timer, any userid)
{
	int client = GetClientOfUserId(userid);
	if (client == 0 || !IsClientInGame(client))
	{
		// Left or map change: forget this timer, the slot may be in use again.
		for (int i = 1; i <= MaxClients; i++)
		{
			if (s_TitanLoading[i].timer == timer)
			{
				s_TitanLoading[i].timer = null;
			}
		}
		return Plugin_Stop;
	}
	s_TitanLoading[client].frame++;
	if (s_TitanLoading[client].frame * TITAN_LOADING_FRAME >= TITAN_LOADING_LIMIT)
	{
		s_TitanLoading[client].timer = null;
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
	if (action == MenuAction_Select && param == TITAN_LOADING_KEY && Titan_LoadingCanCancel(client))
	{
		Titan_StopLoading(client);
		s_TitanLoading[client].cancelledBy = GetClientUserId(client);
	}
	else if (action == MenuAction_Cancel && param == MenuCancel_Interrupted && !s_TitanLoading[client].sending)
	{
		Titan_StopLoading(client); // another menu took the screen
	}
	return 0;
}
