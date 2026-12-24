// titan-challenges: text typed in chat for the challenge cards (#111): the
// search, and the name and goal of a new card. titan-chat hands the player's
// next chat line to this plugin, so nobody else sees it. A new card is made in
// steps: name, objective (GET /challenge-cards/objectives), goal, yes.

/** Seconds a player has to type. */
#define CARD_PROMPT_TIME 60
#define CARD_SEARCH_MIN 2
#define CARD_SEARCH_MAX 40

enum CardPrompt
{
	CardPrompt_None = 0,
	CardPrompt_Search,
	CardPrompt_Name,
	CardPrompt_Goal
}

/** One objective a card can have, with the range of its goal. */
enum struct CardObjective
{
	char code[48];
	char label[64];
	int min;
	int max;
}

/** What the player is typing now. */
CardPrompt g_iCardPrompt[MAXPLAYERS + 1];
/** The menu "Waiting for input..." is on their screen. */
bool g_bCardPromptOpen[MAXPLAYERS + 1];
/** The objectives as last read; the same for everyone. */
ArrayList g_hCardObjectives;

// The card being made.
char g_sNewName[MAXPLAYERS + 1][CARD_NAME_BYTES];
CardObjective g_NewObjective[MAXPLAYERS + 1];
int g_iNewGoal[MAXPLAYERS + 1];

void CardsCreate_ResetClient(int client)
{
	g_iCardPrompt[client] = CardPrompt_None;
	g_bCardPromptOpen[client] = false;
	g_sNewName[client][0] = '\0';
	g_NewObjective[client].code[0] = '\0';
	g_iNewGoal[client] = 0;
}

/* ------------------------------ typing in chat ------------------------------ */

/** Take the player's next chat line for `prompt`, with a menu that says so and can stop it. */
void CardsPrompt_Ask(int client, CardPrompt prompt)
{
	if (!LibraryExists("titan-chat"))
	{
		Titan_PrintToChat(client, "Typing in chat is not available right now. Please try again later.");
		return;
	}
	CardsPrompt_Stop(client);
	if (!TitanChat_CaptureInput(client, CardsPrompt_OnInput, GetClientUserId(client), float(CARD_PROMPT_TIME)))
	{
		Titan_PrintToChat(client, "Another menu waits for your chat text. Finish that first.");
		return;
	}
	g_iCardPrompt[client] = prompt;

	char path[64], what[96], low[16], high[16];
	switch (prompt)
	{
		case CardPrompt_Search:
		{
			strcopy(path, sizeof(path), "Challenge cards -> Search");
			strcopy(what, sizeof(what), "type in chat to search");
		}
		case CardPrompt_Name:
		{
			strcopy(path, sizeof(path), "Challenge cards -> Name");
			FormatEx(what, sizeof(what), "type the name in chat (%d to %d characters)", CARD_NAME_MIN, CARD_NAME_MAX);
		}
		default:
		{
			strcopy(path, sizeof(path), "Challenge cards -> Goal");
			Objective_Number(g_NewObjective[client].min, low, sizeof(low));
			Objective_Number(g_NewObjective[client].max, high, sizeof(high));
			FormatEx(what, sizeof(what), "type the goal in chat (%s to %s)", low, high);
		}
	}
	char line[128], about[192];
	FormatEx(line, sizeof(line), "Waiting for input... %s", what);
	Titan_PrintToChat(client, "%s", line);
	Titan_WrapText(line, about, sizeof(about), TITAN_MENU_WIDTH);
	Menu menu = new Menu(CardsPrompt_Handler);
	TitanMenu_SetTitle(menu, path, about);
	menu.AddItem("", "Cancel");
	menu.ExitBackButton = true;
	g_bCardPromptOpen[client] = menu.Display(client, CARD_PROMPT_TIME);
}

/** Give the chat back to the player. */
static void CardsPrompt_Stop(int client)
{
	if (g_iCardPrompt[client] != CardPrompt_None)
	{
		g_iCardPrompt[client] = CardPrompt_None;
		TitanChat_CancelCapture(client);
	}
}

public int CardsPrompt_Handler(Menu menu, MenuAction action, int client, int param)
{
	if (action == MenuAction_Select || action == MenuAction_Cancel)
	{
		g_bCardPromptOpen[client] = false;
	}
	if (action == MenuAction_Select || (action == MenuAction_Cancel && param == MenuCancel_ExitBack))
	{
		CardsPrompt_Stop(client);
		CardsMenu_Main(client);
	}
	else if (action == MenuAction_Cancel && param == MenuCancel_Exit)
	{
		CardsPrompt_Stop(client);
	}
	else if (action == MenuAction_End)
	{
		delete menu;
	}
	return 0;
}

public void CardsPrompt_OnInput(int client, const char[] text, any userid)
{
	if (client == 0 || GetClientUserId(client) != userid)
	{
		return;
	}
	CardPrompt prompt = g_iCardPrompt[client];
	g_iCardPrompt[client] = CardPrompt_None;
	if (prompt == CardPrompt_None || !Challenges_IsHuman(client))
	{
		return;
	}
	if (g_bCardPromptOpen[client])
	{
		CancelClientMenu(client); // it has its answer: the next menu may open
	}
	char line[256];
	strcopy(line, sizeof(line), text);
	TitanAPI_SanitizeRemoteText(line, sizeof(line));
	TrimString(line);
	if (line[0] == '\0')
	{
		Titan_PrintToChat(client, "Nothing was typed, so the menu stopped waiting.");
		return;
	}
	if (line[0] == '!' || line[0] == '/')
	{
		Titan_PrintToChat(client, "That is a command, so the menu stopped waiting. Type it again to use it.");
		return;
	}
	switch (prompt)
	{
		case CardPrompt_Search: CardsPrompt_Search(client, line);
		case CardPrompt_Name: CardsPrompt_Name(client, line);
		default: CardsPrompt_Goal(client, line);
	}
}

static int CardsPrompt_Length(const char[] text)
{
	int chars = 0;
	for (int i = 0; text[i] != '\0'; i++)
	{
		if ((text[i] & 0xC0) != 0x80)
		{
			chars++;
		}
	}
	return chars;
}

static void CardsPrompt_Search(int client, const char[] line)
{
	if (CardsPrompt_Length(line) < CARD_SEARCH_MIN)
	{
		Titan_PrintToChat(client, "Type at least %d letters.", CARD_SEARCH_MIN);
		CardsPrompt_Ask(client, CardPrompt_Search);
		return;
	}
	// Cut to 40 characters (CARD_LIMITS.searchMax), with ".." only when it is longer.
	char search[128];
	TitanMenu_Fit(search, sizeof(search), line, CARD_SEARCH_MAX);
	CardsMenu_Open(client, "search", search);
}

static void CardsPrompt_Name(int client, const char[] line)
{
	int length = CardsPrompt_Length(line);
	if (length < CARD_NAME_MIN || length > CARD_NAME_MAX)
	{
		Titan_PrintToChat(client, "The name must have %d to %d characters.", CARD_NAME_MIN, CARD_NAME_MAX);
		CardsPrompt_Ask(client, CardPrompt_Name);
		return;
	}
	strcopy(g_sNewName[client], sizeof(g_sNewName[]), line);
	if (g_iNewGoal[client] > 0)
	{
		CardsCreate_Confirm(client); // only the name was changed
		return;
	}
	CardsCreate_Objectives(client);
}

static void CardsPrompt_Goal(int client, char[] line)
{
	ReplaceString(line, 256, ",", "");
	ReplaceString(line, 256, " ", "");
	int goal = Titan_StringToIntClamped(line);
	if (goal < g_NewObjective[client].min || goal > g_NewObjective[client].max)
	{
		char low[16], high[16];
		Objective_Number(g_NewObjective[client].min, low, sizeof(low));
		Objective_Number(g_NewObjective[client].max, high, sizeof(high));
		Titan_PrintToChat(client, "The goal must be a number from %s to %s.", low, high);
		CardsPrompt_Ask(client, CardPrompt_Goal);
		return;
	}
	g_iNewGoal[client] = goal;
	CardsCreate_Confirm(client);
}

/* -------------------------------- a new card -------------------------------- */

void CardsCreate_Begin(int client)
{
	CardsPrompt_Stop(client);
	CardsCreate_ResetClient(client);
	CardsPrompt_Ask(client, CardPrompt_Name);
}

static void CardsCreate_Objectives(int client)
{
	if (!g_bApi)
	{
		Titan_PrintToChat(client, "Challenge cards are not available right now. Please try again.");
		return;
	}
	TitanAPI_Get("/challenge-cards/objectives", null, CardsCreate_OnObjectives, CardsAction_NewAsk(client), 300);
}

public void CardsCreate_OnObjectives(int httpStatus, JSON body, const char[] error, any ask)
{
	int client = CardsAction_Asked(ask);
	if (client == 0)
	{
		return;
	}
	JSONObject root = view_as<JSONObject>(body);
	if (httpStatus != 200 || root == null || !root.HasKey("items"))
	{
		Titan_PrintToChat(client, "The objectives did not load. Please try again.");
		return;
	}
	delete g_hCardObjectives;
	g_hCardObjectives = new ArrayList(sizeof(CardObjective));
	JSONArray items = view_as<JSONArray>(root.Get("items"));
	Menu menu = new Menu(CardsCreate_ObjectiveHandler);
	TitanMenu_SetTitle(menu, "Challenge cards -> Objective", "What must players do?");
	for (int i = 0; i < items.Length; i++)
	{
		JSONObject row = view_as<JSONObject>(items.Get(i));
		CardObjective objective;
		char line[64];
		row.GetString("code", objective.code, sizeof(objective.code));
		row.GetString("label", objective.label, sizeof(objective.label));
		objective.min = row.GetInt("min");
		objective.max = row.GetInt("max");
		delete row;
		TitanAPI_SanitizeRemoteText(objective.label, sizeof(objective.label));
		g_hCardObjectives.PushArray(objective, sizeof(objective));
		TitanMenu_Fit(line, sizeof(line), objective.label);
		menu.AddItem(objective.code, line);
	}
	delete items;
	if (menu.ItemCount == 0)
	{
		menu.AddItem("", "No objectives right now.", ITEMDRAW_DISABLED);
	}
	menu.ExitBackButton = true;
	menu.Display(client, MENU_TIME_FOREVER);
}

public int CardsCreate_ObjectiveHandler(Menu menu, MenuAction action, int client, int param)
{
	if (action == MenuAction_Select)
	{
		char code[48];
		menu.GetItem(param, code, sizeof(code));
		for (int i = 0; g_hCardObjectives != null && i < g_hCardObjectives.Length; i++)
		{
			CardObjective objective;
			g_hCardObjectives.GetArray(i, objective, sizeof(objective));
			if (StrEqual(objective.code, code))
			{
				g_hCardObjectives.GetArray(i, g_NewObjective[client], sizeof(CardObjective));
				CardsPrompt_Ask(client, CardPrompt_Goal);
				return 0;
			}
		}
		CardsCreate_Objectives(client); // the list changed since
	}
	else if (action == MenuAction_Cancel && param == MenuCancel_ExitBack)
	{
		CardsMenu_Main(client);
	}
	else if (action == MenuAction_End)
	{
		delete menu;
	}
	return 0;
}

/** The whole card once more, before it is made; also after the server refused it. */
void CardsCreate_Confirm(int client)
{
	char about[384], goal[16], part[128];
	Titan_WrapText(g_sNewName[client], about, sizeof(about), TITAN_MENU_WIDTH);
	Objective_Number(g_iNewGoal[client], goal, sizeof(goal));
	FormatEx(part, sizeof(part), "\n \n%s\nGoal: %s\n \nYou can't change it later.", g_NewObjective[client].label, goal);
	StrCat(about, sizeof(about), part);
	Menu menu = new Menu(CardsCreate_ConfirmHandler);
	TitanMenu_SetTitle(menu, "Challenge cards -> New card", about);
	menu.AddItem("yes", "Create this card");
	menu.AddItem("name", "Change the name");
	menu.AddItem("objective", "Change the objective");
	menu.AddItem("goal", "Change the goal");
	menu.ExitBackButton = true;
	menu.Display(client, MENU_TIME_FOREVER);
}

public int CardsCreate_ConfirmHandler(Menu menu, MenuAction action, int client, int param)
{
	if (action == MenuAction_Select)
	{
		switch (param)
		{
			case 0: CardsAction_Create(client, g_sNewName[client], g_NewObjective[client].code, g_iNewGoal[client]);
			case 1: CardsPrompt_Ask(client, CardPrompt_Name);
			case 2: CardsCreate_Objectives(client);
			default: CardsPrompt_Ask(client, CardPrompt_Goal);
		}
	}
	else if (action == MenuAction_Cancel && param == MenuCancel_ExitBack)
	{
		CardsMenu_Main(client);
	}
	else if (action == MenuAction_End)
	{
		delete menu;
	}
	return 0;
}
