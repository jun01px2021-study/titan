// titan-plus: `!lt <effect name>` (titantf/titan#1915) searches the names of
// all lost trail effects (titan/search.inc). One hit opens the points to wear
// it on, more hits are a list first. An effect is one number here: its place in
// g_sLostNames, or behind those its place in g_sLostSpecialNames for the few
// that only the special point has.

#define LOST_SEARCH_PARTICLES sizeof(g_sLostNames)
#define LOST_SEARCH_ALL (sizeof(g_sLostNames) + sizeof(g_sLostSpecialNames))

static char s_sLostTyped[MAXPLAYERS + 1][TITAN_SEARCH_LEN];
static int s_iLostFirst[MAXPLAYERS + 1];  // row the list of hits was at
static int s_iLostEffect[MAXPLAYERS + 1]; // the effect whose points are open
static bool s_bLostList[MAXPLAYERS + 1];  // it was picked from a list of hits
static int s_iLostFits[LOST_SEARCH_ALL];  // scratch of LostSearch_Find

void LostSearch_Reset(int client)
{
	s_sLostTyped[client][0] = '\0';
	s_iLostFirst[client] = 0;
	s_iLostEffect[client] = 0;
	s_bLostList[client] = false;
}

/** Opens what the text after the command names. False, with a word in chat, when no effect fits it. */
bool LostSearch_Command(int client)
{
	char typed[TITAN_SEARCH_LEN];
	GetCmdArgString(typed, sizeof(typed));
	StripQuotes(typed);
	TrimString(typed);
	if (typed[0] == '\0')
	{
		return false;
	}
	strcopy(s_sLostTyped[client], sizeof(s_sLostTyped[]), typed);
	int effect;
	int count = LostSearch_Find(typed, effect);
	if (count == 0 && TitanSearch_Singular(typed))
	{
		count = LostSearch_Find(typed, effect);
		if (count > 0)
		{
			strcopy(s_sLostTyped[client], sizeof(s_sLostTyped[]), typed);
		}
	}
	if (count == 0)
	{
		Plus_Reply(client, "No lost trail effect is called \"%s\".", s_sLostTyped[client]);
		return false;
	}
	s_iLostFirst[client] = 0;
	s_bLostList[client] = count > 1;
	if (s_bLostList[client])
	{
		LostSearch_ListMenu(client);
	}
	else
	{
		s_iLostEffect[client] = effect;
		LostSearch_PointsMenu(client, 0);
	}
	return true;
}

/** Fills s_iLostFits and counts the hits; `effect` is the last one. */
static int LostSearch_Find(const char[] typed, int &effect)
{
	int count = 0;
	for (int i = 0; i < LOST_SEARCH_ALL; i++)
	{
		if (i < LOST_SEARCH_PARTICLES)
		{
			s_iLostFits[i] = TitanSearch_Fit(g_sLostNames[i], typed);
		}
		else
		{
			// Most special effects have the name of a particle: those are one row.
			s_iLostFits[i] = TitanSearch_Fit(g_sLostSpecialNames[i - LOST_SEARCH_PARTICLES], typed);
			if (s_iLostFits[i] != TitanFit_None && LostSearch_IsParticle(g_sLostSpecialNames[i - LOST_SEARCH_PARTICLES]))
			{
				s_iLostFits[i] = TitanFit_None;
			}
		}
		if (s_iLostFits[i] != TitanFit_None)
		{
			effect = i;
			count++;
		}
	}
	return count;
}

static bool LostSearch_IsParticle(const char[] name)
{
	for (int i = 0; i < LOST_SEARCH_PARTICLES; i++)
	{
		if (StrEqual(name, g_sLostNames[i]))
		{
			return true;
		}
	}
	return false;
}

static void LostSearch_Name(int effect, char[] name, int maxlen)
{
	if (effect < LOST_SEARCH_PARTICLES)
	{
		strcopy(name, maxlen, g_sLostNames[effect]);
	}
	else
	{
		strcopy(name, maxlen, g_sLostSpecialNames[effect - LOST_SEARCH_PARTICLES]);
	}
}

/** The effects that fit what was typed, whole words first. */
static void LostSearch_ListMenu(int client)
{
	if (!Lost_Ready(client))
	{
		return;
	}
	Menu menu = new Menu(Menu_LostSearchList);
	Titan_MenuTitle(menu, "Lost Trails -> %s", s_sLostTyped[client]);
	int last;
	LostSearch_Find(s_sLostTyped[client], last);
	bool plus = Lost_HasPlus(client);
	char info[8], name[64], label[160];
	for (int fit = TitanFit_Word; fit > TitanFit_None; fit--)
	{
		for (int i = 0; i < LOST_SEARCH_ALL; i++)
		{
			if (s_iLostFits[i] != fit)
			{
				continue;
			}
			IntToString(i, info, sizeof(info));
			LostSearch_Name(i, name, sizeof(name));
			RoleMenu_Label(label, sizeof(label), name, GROUP_PLUS, plus || i < LOST_TAUNT_FROM, false, TITAN_MENU_WIDTH);
			menu.AddItem(info, label);
		}
	}
	menu.ExitBackButton = true;
	menu.DisplayAt(client, s_iLostFirst[client], MENU_TIME_FOREVER);
}

public int Menu_LostSearchList(Menu menu, MenuAction action, int client, int item)
{
	if (action == MenuAction_End)
	{
		delete menu;
	}
	else if (action == MenuAction_Cancel)
	{
		if (item == MenuCancel_ExitBack)
		{
			Lost_Menu(client, g_iLostMenuFirst[client]);
		}
	}
	else if (action == MenuAction_Select)
	{
		char info[8];
		menu.GetItem(item, info, sizeof(info));
		s_iLostFirst[client] = menu.Selection;
		s_iLostEffect[client] = StringToInt(info);
		LostSearch_PointsMenu(client, 0);
	}
	return 0;
}

/** The points one effect can be worn on; the ones that have it now are marked. */
static void LostSearch_PointsMenu(int client, int first)
{
	if (!Lost_Ready(client))
	{
		return;
	}
	int effect = s_iLostEffect[client];
	char name[64], label[160], info[4];
	LostSearch_Name(effect, name, sizeof(name));
	Menu menu = new Menu(Menu_LostSearchPoints);
	Titan_MenuTitle(menu, "Lost Trails -> %s", name);
	bool plus = Lost_HasPlus(client);
	if (effect < LOST_SEARCH_PARTICLES)
	{
		bool open = plus || effect < LOST_TAUNT_FROM;
		for (int i = 0; i < LOST_PARTICLE_POINTS; i++)
		{
			bool worn = StrEqual(g_sLost[client][i], g_sLostParticles[effect]);
			RoleMenu_Label(label, sizeof(label), g_sLostLabels[i], GROUP_PLUS, open, worn);
			IntToString(i, info, sizeof(info));
			menu.AddItem(info, label, worn ? ITEMDRAW_DISABLED : ITEMDRAW_DEFAULT);
		}
		RoleMenu_Label(label, sizeof(label), "Apply To All", GROUP_PLUS, open);
		IntToString(LOST_ALL, info, sizeof(info));
		menu.AddItem(info, label);
	}
	int special = LostSearch_Special(name);
	if (special != -1)
	{
		bool worn = StrEqual(g_sLost[client][LOST_POINTS - 1], g_sLostSpecial[special]);
		RoleMenu_Label(label, sizeof(label), g_sLostLabels[LOST_POINTS - 1], GROUP_PLUS, plus, worn);
		IntToString(LOST_POINTS - 1, info, sizeof(info));
		menu.AddItem(info, label, worn ? ITEMDRAW_DISABLED : ITEMDRAW_DEFAULT);
	}
	menu.ExitBackButton = true;
	menu.DisplayAt(client, first, MENU_TIME_FOREVER);
}

/** Place of the special effect with this name, or -1. */
static int LostSearch_Special(const char[] name)
{
	for (int i = 0; i < sizeof(g_sLostSpecialNames); i++)
	{
		if (StrEqual(name, g_sLostSpecialNames[i]))
		{
			return i;
		}
	}
	return -1;
}

public int Menu_LostSearchPoints(Menu menu, MenuAction action, int client, int item)
{
	if (action == MenuAction_End)
	{
		delete menu;
	}
	else if (action == MenuAction_Cancel)
	{
		if (item == MenuCancel_ExitBack)
		{
			if (s_bLostList[client])
			{
				LostSearch_ListMenu(client);
			}
			else
			{
				Lost_Menu(client, g_iLostMenuFirst[client]);
			}
		}
	}
	else if (action == MenuAction_Select)
	{
		if (!Lost_Ready(client))
		{
			return 0;
		}
		char info[4], name[64];
		menu.GetItem(item, info, sizeof(info));
		LostSearch_Name(s_iLostEffect[client], name, sizeof(name));
		g_iLostMenuPoint[client] = StringToInt(info);
		g_bLostMenuPicked[client] = false;
		if (g_iLostMenuPoint[client] == LOST_POINTS - 1)
		{
			int special = LostSearch_Special(name);
			if (special != -1)
			{
				Lost_Select(client, g_sLostSpecial[special], name);
			}
		}
		else if (s_iLostEffect[client] < LOST_SEARCH_PARTICLES)
		{
			Lost_Select(client, g_sLostParticles[s_iLostEffect[client]], name);
		}
		LostSearch_PointsMenu(client, menu.Selection);
	}
	return 0;
}
