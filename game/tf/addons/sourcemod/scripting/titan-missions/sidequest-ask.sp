// titan-missions: the question menu of the quiz (sidequest-quiz.sp, #1588)
// and the memory kinds (sidequest-quick.sp, #1370): one question, up to seven
// answers in a random order, for every human on RED or BLU. One chance each;
// the first right answer wins it for the team, and teammates who were right
// before the contract ends are paid too.

#define SQ_ASK_MOST 7
#define SQ_ASK_TEXT 128

static Menu s_hSqAsk;
static char s_sSqAsk[SQ_ASK_MOST][SQ_ASK_TEXT]; // the right answer first, as added
static int s_iSqAskCount;
static bool s_bSqAskDone[MAXPLAYERS + 1];

/** Closes the menu for everyone and forgets the question. */
void SideQuestAsk_Clear()
{
	delete s_hSqAsk;
	s_iSqAskCount = 0;
	for (int client = 0; client <= MaxClients; client++)
	{
		s_bSqAskDone[client] = false;
	}
}

/** One more answer; the first one added is the right one. */
void SideQuestAsk_Add(const char[] text)
{
	if (s_iSqAskCount < SQ_ASK_MOST && text[0] != '\0')
	{
		strcopy(s_sSqAsk[s_iSqAskCount++], SQ_ASK_TEXT, text);
	}
}

/** `text` is one of the answers added so far. */
bool SideQuestAsk_Has(const char[] text)
{
	for (int i = 0; i < s_iSqAskCount; i++)
	{
		if (StrEqual(s_sSqAsk[i], text, false))
		{
			return true;
		}
	}
	return false;
}

/** Shows `question` with the answers added, shuffled, for `seconds`. */
void SideQuestAsk_Open(const char[] question, int seconds)
{
	int order[SQ_ASK_MOST];
	for (int i = 0; i < s_iSqAskCount; i++)
	{
		int at = GetRandomInt(0, i);
		order[i] = order[at];
		order[at] = i;
	}
	char title[400] = "";
	Titan_Wrap(question, title, sizeof(title), 44, 6);
	s_hSqAsk = new Menu(SideQuestAsk_Handler);
	Titan_MenuTitle(s_hSqAsk, "Team Contract\n \n%s\n ", title);
	for (int i = 0; i < s_iSqAskCount; i++)
	{
		// "1" marks the right one.
		s_hSqAsk.AddItem(order[i] == 0 ? "1" : "0", s_sSqAsk[order[i]]);
	}
	s_hSqAsk.Pagination = MENU_NO_PAGINATION;
	s_hSqAsk.ExitButton = true;
	for (int client = 1; client <= MaxClients; client++)
	{
		if (QL_IsHuman(client) && SideQuestKills_Team(client) != 0)
		{
			s_hSqAsk.Display(client, seconds);
		}
	}
}

/** Everyone who got the question has answered or closed it. */
bool SideQuestAsk_AllDone()
{
	for (int client = 1; client <= MaxClients; client++)
	{
		if (QL_IsHuman(client) && SideQuestKills_Team(client) != 0 && !s_bSqAskDone[client])
		{
			return false;
		}
	}
	return true;
}

public int SideQuestAsk_Handler(Menu menu, MenuAction action, int client, int item)
{
	if (action == MenuAction_Cancel)
	{
		s_bSqAskDone[client] = true;
	}
	// The handle stays ours: one menu for everyone, closed by SideQuestAsk_Clear.
	if (action != MenuAction_Select || menu != s_hSqAsk || s_bSqAskDone[client])
	{
		return 0;
	}
	s_bSqAskDone[client] = true;
	char right[4];
	menu.GetItem(item, right, sizeof(right));
	if (right[0] == '1')
	{
		SideQuestKills_First(client);
		return 0;
	}
	Titan_PrintPlain(client, "Not right. Your team can still win it.");
	return 0;
}
