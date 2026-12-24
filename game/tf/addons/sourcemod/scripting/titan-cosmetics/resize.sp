// titan-cosmetics: the size of a Titan+ player's body, head, torso and hands (titantf/titan#1376):
// the settings `bodySize`, `headSize`, `torsoSize` and `handSize` of the account. The resize
// plugin, which has no source, still does the resizing and its check for room, but it forgot the
// sizes at each map change and server. Its menus are answered here now, so a pick is saved:
//
//   !resizeme !body !big       !resizemyhead !head !heads
//   !resizemytorso !torso      !resizemyhands !hands !hand      !resetme sets all four to normal
//
// A pick is given to that plugin through its own menu functions, so nothing else of it changes.
// Not saved: a size typed after a command, which lasts as before, and what staff or a consumable
// do to a player. Without Titan+ the choice stays on the account and is not used.
// Nobody is resized by this file in the modes without skins, or while they are the boss.

#define RESIZE_PLUGIN "resize.smx"
#define RESIZE_PARTS 4
#define RESIZE_BODY 0
#define RESIZE_SIZES 5

static const char s_sSizeKeys[RESIZE_PARTS][] = { "bodySize", "headSize", "torsoSize", "handSize" };
/** The menu functions of the resize plugin: the item info is the scale. */
static const char s_sSizeCalls[RESIZE_PARTS][] = {
	"ResizeMenuHandler", "ResizeHeadMenuHandler", "ResizeTorsoMenuHandler", "ResizeHandsMenuHandler"
};
/** The scale of each option, as in sm_resize_menuitems (titan-server/cvars.sp). */
static const char s_sSizes[RESIZE_SIZES][] = { "1.0", "1.25", "2.0", "3.5", "5.0" };

/** The size we last put on each part, 0 none. */
static int s_iSizeInUse[MAXPLAYERS + 1][RESIZE_PARTS];
/** The size tried in this life, so a body without room is not tried again every few seconds. */
static int s_iSizeTried[MAXPLAYERS + 1][RESIZE_PARTS];

void Resize_Init()
{
	static const char body[][] = { "sm_resizeme", "sm_body", "sm_big" };
	static const char head[][] = { "sm_resizemyhead", "sm_head", "sm_heads" };
	static const char torso[][] = { "sm_resizemytorso", "sm_torso" };
	static const char hands[][] = { "sm_resizemyhands", "sm_hands", "sm_hand" };
	for (int i = 0; i < sizeof(body); i++)
	{
		AddCommandListener(Listener_ResizeBody, body[i]);
	}
	for (int i = 0; i < sizeof(head); i++)
	{
		AddCommandListener(Listener_ResizeHead, head[i]);
	}
	for (int i = 0; i < sizeof(torso); i++)
	{
		AddCommandListener(Listener_ResizeTorso, torso[i]);
	}
	for (int i = 0; i < sizeof(hands); i++)
	{
		AddCommandListener(Listener_ResizeHands, hands[i]);
	}
	AddCommandListener(Listener_ResizeReset, "sm_resetme");
	for (int client = 1; client <= MaxClients; client++)
	{
		Resize_Reset(client);
	}
}

void Resize_Reset(int client)
{
	for (int part = 0; part < RESIZE_PARTS; part++)
	{
		s_iSizeInUse[client][part] = 0;
		s_iSizeTried[client][part] = -1;
	}
}

/** The account's size of a part; a value this plugin does not know is the normal size. */
static bool Resize_Saved(int client, int part, int &size)
{
	if (!Choices_Get(client, s_sSizeKeys[part], size))
	{
		return false;
	}
	if (size < 0 || size >= RESIZE_SIZES)
	{
		size = 0;
	}
	return true;
}

/** The running resize plugin, null on a server without it. */
static Handle Resize_Plugin()
{
	Handle plugin = FindPluginByFile(RESIZE_PLUGIN);
	if (plugin != null && GetPluginStatus(plugin) != Plugin_Running)
	{
		plugin = null;
	}
	return plugin;
}

static bool Resize_Allowed(int client)
{
	return CheckCommandAccess(client, "sm_resizeme", ADMFLAG_CUSTOM6);
}

/** Which size the body has now, -1 for one that is not in the list: a robot, a typed size. */
static int Resize_BodyNow(int client)
{
	float scale = GetEntPropFloat(client, Prop_Send, "m_flModelScale");
	for (int size = 0; size < RESIZE_SIZES; size++)
	{
		if (FloatAbs(scale - StringToFloat(s_sSizes[size])) < 0.01)
		{
			return size;
		}
	}
	return -1;
}

/** Gives one size to the resize plugin, as if it was picked in its own menu. */
static void Resize_Give(int client, int part, int size)
{
	s_iSizeTried[client][part] = size;
	Handle plugin = Resize_Plugin();
	if (plugin == null)
	{
		return;
	}
	Function pick = GetFunctionByName(plugin, s_sSizeCalls[part]);
	if (pick == INVALID_FUNCTION)
	{
		return;
	}
	Menu menu = new Menu(Menu_ResizeNone);
	menu.AddItem(s_sSizes[size], s_sSizes[size]);
	Call_StartFunction(plugin, pick);
	Call_PushCell(menu);
	Call_PushCell(MenuAction_Select);
	Call_PushCell(client);
	Call_PushCell(0);
	Call_Finish();
	delete menu;
	// It refuses a body without room, and tells the player.
	if (part != RESIZE_BODY || Resize_BodyNow(client) == size)
	{
		s_iSizeInUse[client][part] = size;
	}
}

/** Never shown: Resize_Give only needs a menu to carry the size. */
public int Menu_ResizeNone(Menu menu, MenuAction action, int client, int item)
{
	return 0;
}

/** The account's sizes on the player: `spawn` one frame after a spawn, else after a change. */
void Resize_Sync(int client, bool spawn)
{
	if (!IsClientInGame(client) || !IsPlayerAlive(client) || !Resize_Allowed(client) || Resize_Plugin() == null
		|| Cosmetics_NoSkinMode() || (Cosmetics_BossMode() && GetClientTeam(client) == view_as<int>(TFTeam_Blue)))
	{
		return;
	}
	for (int part = 0; part < RESIZE_PARTS; part++)
	{
		int size;
		if (!Resize_Saved(client, part, size))
		{
			continue;
		}
		if (part == RESIZE_BODY && Resize_IsEngineer(client))
		{
			size = 0;
		}
		if (Resize_Needed(client, part, size, spawn))
		{
			Resize_Give(client, part, size);
		}
	}
}

/** The resize plugin's command does not resize the body of an Engineer. */
static bool Resize_IsEngineer(int client)
{
	return TF2_GetPlayerClass(client) == TFClass_Engineer;
}

static bool Resize_Needed(int client, int part, int size, bool spawn)
{
	if (!spawn && s_iSizeTried[client][part] == size)
	{
		return false;
	}
	if (part != RESIZE_BODY)
	{
		return s_iSizeInUse[client][part] != size;
	}
	int now = Resize_BodyNow(client);
	if (s_iSizeInUse[client][part] == size)
	{
		// At a spawn without room that plugin makes the player normal again.
		return spawn && size > 0 && now == 0;
	}
	return now != -1;
}

/** For the log line of choices.sp. False when every part is normal and there is no glow. */
bool Resize_Describe(int client, char[] out, int maxlen)
{
	int sizes[RESIZE_PARTS], glow;
	bool chosen = false;
	for (int part = 0; part < RESIZE_PARTS; part++)
	{
		if (Resize_Saved(client, part, sizes[part]) && sizes[part] > 0)
		{
			chosen = true;
		}
	}
	Choices_Get(client, "glow", glow);
	FormatEx(out, maxlen, "size=%d/%d/%d/%d glow=%d", sizes[0], sizes[1], sizes[2], sizes[3], glow);
	return chosen || glow != 0;
}

/* --------------------------------- commands -------------------------------- */

/** The list of sizes of one part, in place of the resize plugin's own. */
static Action Resize_Open(int client, int part, int args, MenuHandler handler)
{
	if (args > 0 || !Choices_TakesOver(client, s_sSizeKeys[part]) || !Resize_Allowed(client) || Resize_Plugin() == null)
	{
		return Plugin_Continue;
	}
	Choices_Menu(client, s_sSizeKeys[part], handler);
	return Plugin_Stop;
}

public Action Listener_ResizeBody(int client, const char[] command, int args)
{
	return Resize_Open(client, RESIZE_BODY, args, Menu_ResizeBody);
}

public Action Listener_ResizeHead(int client, const char[] command, int args)
{
	return Resize_Open(client, 1, args, Menu_ResizeHead);
}

public Action Listener_ResizeTorso(int client, const char[] command, int args)
{
	return Resize_Open(client, 2, args, Menu_ResizeTorso);
}

public Action Listener_ResizeHands(int client, const char[] command, int args)
{
	return Resize_Open(client, 3, args, Menu_ResizeHands);
}

/** The resize plugin still makes the player normal; this saves it. */
public Action Listener_ResizeReset(int client, const char[] command, int args)
{
	if (!Cosmetics_IsHuman(client) || !Resize_Allowed(client) || Resize_Plugin() == null)
	{
		return Plugin_Continue;
	}
	for (int part = 0; part < RESIZE_PARTS; part++)
	{
		int size;
		s_iSizeInUse[client][part] = 0;
		s_iSizeTried[client][part] = 0;
		if (Resize_Saved(client, part, size) && size > 0)
		{
			TitanAPI_SetSetting(client, s_sSizeKeys[part], 0);
		}
	}
	return Plugin_Continue;
}

static void Resize_OnPick(Menu menu, MenuAction action, int client, int item, int part, MenuHandler handler)
{
	if (action == MenuAction_End)
	{
		delete menu;
	}
	else if (action == MenuAction_Cancel && item == MenuCancel_ExitBack)
	{
		FakeClientCommand(client, "sm_settings");
	}
	else if (action == MenuAction_Select && g_bApi && Resize_Allowed(client))
	{
		int size = Choices_Picked(menu, item);
		// First, so that the change of the setting does not resize the player a second time.
		s_iSizeTried[client][part] = size;
		TitanAPI_SetSetting(client, s_sSizeKeys[part], size);
		if (part == RESIZE_BODY && size > 0 && Resize_IsEngineer(client))
		{
			Cosmetics_Reply(client, "Saved. Engineers keep their normal size, so it shows on your other classes.");
		}
		else if (IsPlayerAlive(client))
		{
			Resize_Give(client, part, size);
		}
		Choices_Menu(client, s_sSizeKeys[part], handler, menu.Selection);
	}
}

public int Menu_ResizeBody(Menu menu, MenuAction action, int client, int item)
{
	Resize_OnPick(menu, action, client, item, RESIZE_BODY, Menu_ResizeBody);
	return 0;
}

public int Menu_ResizeHead(Menu menu, MenuAction action, int client, int item)
{
	Resize_OnPick(menu, action, client, item, 1, Menu_ResizeHead);
	return 0;
}

public int Menu_ResizeTorso(Menu menu, MenuAction action, int client, int item)
{
	Resize_OnPick(menu, action, client, item, 2, Menu_ResizeTorso);
	return 0;
}

public int Menu_ResizeHands(Menu menu, MenuAction action, int client, int item)
{
	Resize_OnPick(menu, action, client, item, 3, Menu_ResizeHands);
	return 0;
}
