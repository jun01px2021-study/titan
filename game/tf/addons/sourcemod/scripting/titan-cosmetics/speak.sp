// titan-cosmetics: the speak menu (legacy titan/misc/speak/function.sp): play
// any of ~8 600 voice lines on the player's voice channel, heard by everyone.
// The previous line of the player is stopped first. Tables in speak_data.sp.
// `!speak <text>` searches the names of all lines in one pass (search_pure.sp).

static const char g_sSpeakCategories[][] =
{
	"Bombinomicon",
	"HHH",
	"Monoculus",
	"Mann Brothers",
	"Merasmus",
	"Wheatley",
	"Destruction Robot",
	"Miss Pauling",
	"Administrator",
	"Scout",
	"Soldier",
	"Pyro",
	"Demoman",
	"Heavy",
	"Engineer",
	"Medic",
	"Sniper",
	"Spy",
	"Others"
};

/** A hit of a search: its category times this plus the line. A whole category is -1 - category. */
#define SPEAK_ID 10000

int g_iSpeakCategory[MAXPLAYERS + 1];
static int s_iSpeakPage[MAXPLAYERS + 1];     // of the categories
static int s_iSpeakHitPage[MAXPLAYERS + 1];  // of the hits of a search
static bool s_bSpeakFromHits[MAXPLAYERS + 1]; // the open category was picked in the hits
char g_sSpeakLast[MAXPLAYERS + 1][PLATFORM_MAX_PATH];

void Speak_Init()
{
	// No sm_say: stock basechat owns it (admin broadcast), docs/ops/game-servers.md.
	static const char aliases[][] = { "sm_speak", "sm_speakmenu", "sm_vo", "sm_voice", "sm_voices", "sm_voiceline", "sm_voicelines" };
	for (int i = 0; i < sizeof(aliases); i++)
	{
		RegConsoleCmd(aliases[i], Command_Speak, "Open the voice line menu, or search it: sm_speak [text]");
	}
}

void Speak_OnDisconnect(int client)
{
	g_sSpeakLast[client][0] = '\0';
	g_iSpeakCategory[client] = 0;
	s_iSpeakPage[client] = 0;
	s_iSpeakHitPage[client] = 0;
	s_bSpeakFromHits[client] = false;
}

/** Number of lines of a category. */
int Speak_Count(int category)
{
	switch (category)
	{
		case 0:
		{
			return sizeof(g_sSpeakBombinomicon);
		}
		case 1:
		{
			return sizeof(g_sSpeakHHH);
		}
		case 2:
		{
			return sizeof(g_sSpeakMonoculus);
		}
		case 3:
		{
			return sizeof(g_sSpeakMannBrothers);
		}
		case 4:
		{
			return sizeof(g_sSpeakMeasmus);
		}
		case 5:
		{
			return sizeof(g_sSpeakWheatley);
		}
		case 6:
		{
			return sizeof(g_sSpeakDestructionBot);
		}
		case 7:
		{
			return sizeof(g_sSpeakMissPauling);
		}
		case 8:
		{
			return sizeof(g_sSpeakAdministrator);
		}
		case 9:
		{
			return sizeof(g_sSpeakScout);
		}
		case 10:
		{
			return sizeof(g_sSpeakSoldier);
		}
		case 11:
		{
			return sizeof(g_sSpeakPyro);
		}
		case 12:
		{
			return sizeof(g_sSpeakDemoman);
		}
		case 13:
		{
			return sizeof(g_sSpeakHeavy);
		}
		case 14:
		{
			return sizeof(g_sSpeakEngineer);
		}
		case 15:
		{
			return sizeof(g_sSpeakMedic);
		}
		case 16:
		{
			return sizeof(g_sSpeakSniper);
		}
		case 17:
		{
			return sizeof(g_sSpeakSpy);
		}
		case 18:
		{
			return sizeof(g_sSpeakOthers);
		}
	}
	return 0;
}

/** Sound path and display name of line `index` of `category`. */
void Speak_Line(int category, int index, char[] path, int pathLen, char[] name, int nameLen)
{
	switch (category)
	{
		case 0:
		{
			strcopy(path, pathLen, g_sSpeakBombinomicon[index]);
			strcopy(name, nameLen, g_sSpeakBombinomiconNames[index]);
		}
		case 1:
		{
			strcopy(path, pathLen, g_sSpeakHHH[index]);
			strcopy(name, nameLen, g_sSpeakHHHNames[index]);
		}
		case 2:
		{
			strcopy(path, pathLen, g_sSpeakMonoculus[index]);
			strcopy(name, nameLen, g_sSpeakMonoculusNames[index]);
		}
		case 3:
		{
			strcopy(path, pathLen, g_sSpeakMannBrothers[index]);
			strcopy(name, nameLen, g_sSpeakMannBrothersNames[index]);
		}
		case 4:
		{
			strcopy(path, pathLen, g_sSpeakMeasmus[index]);
			strcopy(name, nameLen, g_sSpeakMeasmusNames[index]);
		}
		case 5:
		{
			strcopy(path, pathLen, g_sSpeakWheatley[index]);
			strcopy(name, nameLen, g_sSpeakWheatleyNames[index]);
		}
		case 6:
		{
			strcopy(path, pathLen, g_sSpeakDestructionBot[index]);
			strcopy(name, nameLen, g_sSpeakDestructionBotNames[index]);
		}
		case 7:
		{
			strcopy(path, pathLen, g_sSpeakMissPauling[index]);
			strcopy(name, nameLen, g_sSpeakMissPaulingNames[index]);
		}
		case 8:
		{
			strcopy(path, pathLen, g_sSpeakAdministrator[index]);
			strcopy(name, nameLen, g_sSpeakAdministratorNames[index]);
		}
		case 9:
		{
			strcopy(path, pathLen, g_sSpeakScout[index]);
			strcopy(name, nameLen, g_sSpeakScoutNames[index]);
		}
		case 10:
		{
			strcopy(path, pathLen, g_sSpeakSoldier[index]);
			strcopy(name, nameLen, g_sSpeakSoldierNames[index]);
		}
		case 11:
		{
			strcopy(path, pathLen, g_sSpeakPyro[index]);
			strcopy(name, nameLen, g_sSpeakPyroNames[index]);
		}
		case 12:
		{
			strcopy(path, pathLen, g_sSpeakDemoman[index]);
			strcopy(name, nameLen, g_sSpeakDemomanNames[index]);
		}
		case 13:
		{
			strcopy(path, pathLen, g_sSpeakHeavy[index]);
			strcopy(name, nameLen, g_sSpeakHeavyNames[index]);
		}
		case 14:
		{
			strcopy(path, pathLen, g_sSpeakEngineer[index]);
			strcopy(name, nameLen, g_sSpeakEngineerNames[index]);
		}
		case 15:
		{
			strcopy(path, pathLen, g_sSpeakMedic[index]);
			strcopy(name, nameLen, g_sSpeakMedicNames[index]);
		}
		case 16:
		{
			strcopy(path, pathLen, g_sSpeakSniper[index]);
			strcopy(name, nameLen, g_sSpeakSniperNames[index]);
		}
		case 17:
		{
			strcopy(path, pathLen, g_sSpeakSpy[index]);
			strcopy(name, nameLen, g_sSpeakSpyNames[index]);
		}
		case 18:
		{
			strcopy(path, pathLen, g_sSpeakOthers[index]);
			strcopy(name, nameLen, g_sSpeakOthersNames[index]);
		}
	}
}

/** Look for the search in the names of a category. */
static void Speak_SearchLines(int category)
{
	switch (category)
	{
		case 0: CosSearch_AddList(g_sSpeakBombinomiconNames, sizeof(g_sSpeakBombinomiconNames), 0 * SPEAK_ID);
		case 1: CosSearch_AddList(g_sSpeakHHHNames, sizeof(g_sSpeakHHHNames), 1 * SPEAK_ID);
		case 2: CosSearch_AddList(g_sSpeakMonoculusNames, sizeof(g_sSpeakMonoculusNames), 2 * SPEAK_ID);
		case 3: CosSearch_AddList(g_sSpeakMannBrothersNames, sizeof(g_sSpeakMannBrothersNames), 3 * SPEAK_ID);
		case 4: CosSearch_AddList(g_sSpeakMeasmusNames, sizeof(g_sSpeakMeasmusNames), 4 * SPEAK_ID);
		case 5: CosSearch_AddList(g_sSpeakWheatleyNames, sizeof(g_sSpeakWheatleyNames), 5 * SPEAK_ID);
		case 6: CosSearch_AddList(g_sSpeakDestructionBotNames, sizeof(g_sSpeakDestructionBotNames), 6 * SPEAK_ID);
		case 7: CosSearch_AddList(g_sSpeakMissPaulingNames, sizeof(g_sSpeakMissPaulingNames), 7 * SPEAK_ID);
		case 8: CosSearch_AddList(g_sSpeakAdministratorNames, sizeof(g_sSpeakAdministratorNames), 8 * SPEAK_ID);
		case 9: CosSearch_AddList(g_sSpeakScoutNames, sizeof(g_sSpeakScoutNames), 9 * SPEAK_ID);
		case 10: CosSearch_AddList(g_sSpeakSoldierNames, sizeof(g_sSpeakSoldierNames), 10 * SPEAK_ID);
		case 11: CosSearch_AddList(g_sSpeakPyroNames, sizeof(g_sSpeakPyroNames), 11 * SPEAK_ID);
		case 12: CosSearch_AddList(g_sSpeakDemomanNames, sizeof(g_sSpeakDemomanNames), 12 * SPEAK_ID);
		case 13: CosSearch_AddList(g_sSpeakHeavyNames, sizeof(g_sSpeakHeavyNames), 13 * SPEAK_ID);
		case 14: CosSearch_AddList(g_sSpeakEngineerNames, sizeof(g_sSpeakEngineerNames), 14 * SPEAK_ID);
		case 15: CosSearch_AddList(g_sSpeakMedicNames, sizeof(g_sSpeakMedicNames), 15 * SPEAK_ID);
		case 16: CosSearch_AddList(g_sSpeakSniperNames, sizeof(g_sSpeakSniperNames), 16 * SPEAK_ID);
		case 17: CosSearch_AddList(g_sSpeakSpyNames, sizeof(g_sSpeakSpyNames), 17 * SPEAK_ID);
		case 18: CosSearch_AddList(g_sSpeakOthersNames, sizeof(g_sSpeakOthersNames), 18 * SPEAK_ID);
	}
}

/** Search the categories, then every line: "heavy" gives the Heavy first, "heavy thanks" only his lines. */
static int Speak_Search(int client, const char[] typed)
{
	CosSearch_Begin(typed);
	for (int i = 0; i < sizeof(g_sSpeakCategories); i++)
	{
		if (CosSearch_In(g_sSpeakCategories[i]))
		{
			CosSearch_Add(-1 - i, TitanFit_Word);
		}
	}
	for (int i = 0; i < sizeof(g_sSpeakCategories) && !CosSearch_Full(); i++)
	{
		CosSearch_In(g_sSpeakCategories[i]);
		Speak_SearchLines(i);
	}
	return Search_Keep(client, SearchKind_Speak, typed);
}

public Action Command_Speak(int client, int args)
{
	if (!Cosmetics_IsHuman(client))
	{
		return Plugin_Handled;
	}
	s_bSpeakFromHits[client] = false;
	char typed[SEARCH_TYPED_LEN];
	if (!Search_Argument(typed, sizeof(typed)))
	{
		Speak_Menu(client, 0);
		return Plugin_Handled;
	}
	int count = Speak_Search(client, typed);
	if (count == 0)
	{
		Search_NotFound(client, "voice line");
		Speak_Menu(client, 0);
	}
	else if (count > 1)
	{
		Speak_HitMenu(client, 0);
	}
	else if (Search_Hit(client, 0) < 0)
	{
		g_iSpeakCategory[client] = -1 - Search_Hit(client, 0);
		Speak_CategoryMenu(client, 0);
	}
	else
	{
		char name[96];
		Speak_PlayHit(client, Search_Hit(client, 0), name, sizeof(name));
		Cosmetics_Reply(client, "Playing \"%s\".", name);
	}
	return Plugin_Handled;
}

void Speak_Menu(int client, int position)
{
	Menu menu = new Menu(Menu_Speak);
	Titan_MenuTitle(menu, "Speak\n \n");
	char id[4];
	for (int i = 0; i < sizeof(g_sSpeakCategories); i++)
	{
		IntToString(i, id, sizeof(id));
		menu.AddItem(id, g_sSpeakCategories[i]);
	}
	menu.ExitBackButton = false;
	menu.DisplayAt(client, position, MENU_TIME_FOREVER);
}

public int Menu_Speak(Menu menu, MenuAction action, int client, int item)
{
	if (action == MenuAction_End)
	{
		delete menu;
	}
	else if (action == MenuAction_Select)
	{
		char id[4];
		menu.GetItem(item, id, sizeof(id));
		s_iSpeakPage[client] = menu.Selection;
		s_bSpeakFromHits[client] = false;
		g_iSpeakCategory[client] = StringToInt(id);
		Speak_CategoryMenu(client, 0);
	}
	return 0;
}

/** Only what the search found, the categories first. */
static void Speak_HitMenu(int client, int position)
{
	int count = Search_Count(client, SearchKind_Speak);
	if (count == 0)
	{
		Speak_Menu(client, s_iSpeakPage[client]);
		return;
	}
	Menu menu = new Menu(Menu_SpeakHits);
	Search_Title(menu, client, "Speak");
	char id[12], label[128], path[PLATFORM_MAX_PATH], name[96];
	for (int i = 0; i < count; i++)
	{
		int hit = Search_Hit(client, i);
		if (hit < 0)
		{
			FormatEx(label, sizeof(label), "» %s (%d lines)", g_sSpeakCategories[-1 - hit], Speak_Count(-1 - hit));
		}
		else
		{
			Speak_Line(hit / SPEAK_ID, hit % SPEAK_ID, path, sizeof(path), name, sizeof(name));
			FormatEx(label, sizeof(label), "%s (%s)", name, g_sSpeakCategories[hit / SPEAK_ID]);
			if (strlen(label) > TITAN_MENU_WIDTH)
			{
				TitanMenu_Fit(label, sizeof(label), name);
			}
		}
		IntToString(hit, id, sizeof(id));
		menu.AddItem(id, label);
	}
	menu.ExitBackButton = true;
	menu.DisplayAt(client, position, MENU_TIME_FOREVER);
}

public int Menu_SpeakHits(Menu menu, MenuAction action, int client, int item)
{
	if (action == MenuAction_End)
	{
		delete menu;
	}
	else if (action == MenuAction_Cancel && item == MenuCancel_ExitBack)
	{
		Speak_Menu(client, 0);
	}
	else if (action == MenuAction_Select)
	{
		char id[12], name[96];
		menu.GetItem(item, id, sizeof(id));
		int hit = StringToInt(id);
		if (hit < 0)
		{
			s_iSpeakHitPage[client] = menu.Selection;
			s_bSpeakFromHits[client] = true;
			g_iSpeakCategory[client] = -1 - hit;
			Speak_CategoryMenu(client, 0);
			return 0;
		}
		Speak_PlayHit(client, hit, name, sizeof(name));
		Speak_HitMenu(client, menu.Selection);
	}
	return 0;
}

static void Speak_PlayHit(int client, int hit, char[] name, int maxlen)
{
	char path[PLATFORM_MAX_PATH];
	Speak_Line(hit / SPEAK_ID, hit % SPEAK_ID, path, sizeof(path), name, maxlen);
	Speak_Play(client, path);
}

static void Speak_Play(int client, const char[] sound)
{
	if (g_sSpeakLast[client][0] != '\0')
	{
		StopSound(client, SNDCHAN_VOICE, g_sSpeakLast[client]);
	}
	strcopy(g_sSpeakLast[client], sizeof(g_sSpeakLast[]), sound);
	PrecacheSound(sound);
	EmitSoundToAll(sound, client, SNDCHAN_VOICE, _, _, 1.0, 100);
}

void Speak_CategoryMenu(int client, int position)
{
	int category = g_iSpeakCategory[client];
	if (category < 0 || category >= sizeof(g_sSpeakCategories))
	{
		return;
	}
	Menu menu = new Menu(Menu_SpeakCategory);
	Titan_MenuTitle(menu, "Speak -> %s\n \n", g_sSpeakCategories[category]);
	char path[PLATFORM_MAX_PATH], name[96], label[96];
	int count = Speak_Count(category);
	for (int i = 0; i < count; i++)
	{
		Speak_Line(category, i, path, sizeof(path), name, sizeof(name));
		TitanMenu_Fit(label, sizeof(label), name);
		menu.AddItem(path, label);
	}
	menu.ExitBackButton = true;
	menu.DisplayAt(client, position, MENU_TIME_FOREVER);
}

public int Menu_SpeakCategory(Menu menu, MenuAction action, int client, int item)
{
	if (action == MenuAction_End)
	{
		delete menu;
	}
	else if (action == MenuAction_Cancel && item == MenuCancel_ExitBack)
	{
		if (s_bSpeakFromHits[client])
		{
			Speak_HitMenu(client, s_iSpeakHitPage[client]);
		}
		else
		{
			Speak_Menu(client, s_iSpeakPage[client]);
		}
	}
	else if (action == MenuAction_Select)
	{
		char sound[PLATFORM_MAX_PATH];
		menu.GetItem(item, sound, sizeof(sound));
		Speak_Play(client, sound);
		Speak_CategoryMenu(client, menu.Selection);
	}
	return 0;
}
