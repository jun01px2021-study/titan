// titan-missions: how the side panel of a team contract is laid out (#1588).
// Pure text, no game state: included by titan-missions.sp and by
// tests/test-titan-missions-panel.sp.
//
//   Team Contracts
//   0:15 left
//   Reward: 500 XP + item chance
//
//   Both teams
//   Be the first to answer
//   the quiz question right
//
//   Goal: be first (2 players)
//
//   Pick your answer in the menu
//
// With one team playing (MvM, #1663) "Both teams" is not there, the objective
// reads "Answer the quiz question right before time runs out" and "2 of 5
// right" is one more part at the end.

/**
 * Heading of the side panel's Team contracts group (#1251): the goal contract
 * block (order 10) carries it, else the kind's block (order 11), so
 * it shows once, above the player's own contract (titan-contracts, 100).
 * Title case like the rest of the HUD ("Team Contract" start panel, #1280).
 */
#define TEAM_CONTRACTS_HEADER "Team Contracts\n"

#define TEAM_PANEL_ROOM 248     // bytes of one page of the side panel (PANEL_BLOCK_ROOM in titan-hud/pages.sp)
#define TEAM_PANEL_WRAP 34      // bytes per line
#define TEAM_PANEL_OBJECTIVE 256

/**
 * Bytes `text` takes in the side panel: a number of one digit counts as two
 * (as Panel_Measure in titan-hud/pages.sp) and a "%" as the full-width one.
 */
stock int TeamPanel_Size(const char[] text)
{
	int size = 0;
	for (int i = 0; text[i] != '\0'; i++)
	{
		size += text[i] == '%' ? 3 : 1;
		if (IsCharNumeric(text[i]) && !IsCharNumeric(text[i + 1]) && (i == 0 || !IsCharNumeric(text[i - 1])))
		{
			size++;
		}
	}
	return size;
}

/** `part` with an empty line under it; an empty part adds nothing, so no double gap. */
static void TeamPanel_Add(char[] out, int maxlen, const char[] part)
{
	if (part[0] != '\0')
	{
		StrCat(out, maxlen, part);
		StrCat(out, maxlen, "\n \n");
	}
}

static void TeamPanel_Compose(char[] out, int maxlen, const char[] when, const char[] reward, bool both, const char[] objective, const char[] goal, const char[] progress)
{
	FormatEx(out, maxlen, TEAM_CONTRACTS_HEADER ... "%s\nReward: %s\n \n%s", when, reward, both ? "Both teams\n" : "");
	TeamPanel_Add(out, maxlen, objective);
	TeamPanel_Add(out, maxlen, goal);
	TeamPanel_Add(out, maxlen, progress);
}

/** Leaves the last line out, "..." shows it. False when there is only one line. */
static bool TeamPanel_DropLine(char[] text, int maxlen)
{
	int cut = FindCharInString(text, '\n', true);
	if (cut <= 0)
	{
		return false;
	}
	text[cut] = '\0';
	int length = strlen(text);
	if (length < 3 || strcmp(text[length - 3], "...") != 0)
	{
		StrCat(text, maxlen, "...");
	}
	return true;
}

/**
 * Name, time left and reward, then the objective, the goal and the progress,
 * each with an empty line around it. `both`: "Both teams" is a line of its own
 * above the objective. A text too long for one page loses words, never a gap:
 * first the player count of the goal, then the objective's last lines.
 */
stock void TeamPanel_Layout(char[] out, int maxlen, const char[] when, const char[] reward, bool both, const char[] objective, const char[] goal, const char[] progress)
{
	char lines[TEAM_PANEL_OBJECTIVE];
	char aim[64];
	strcopy(lines, sizeof(lines), objective);
	strcopy(aim, sizeof(aim), goal);
	TeamPanel_Compose(out, maxlen, when, reward, both, lines, aim, progress);
	if (TeamPanel_Size(out) <= TEAM_PANEL_ROOM)
	{
		return;
	}
	int count = StrContains(aim, " (");
	if (count > 0)
	{
		aim[count] = '\0';
	}
	do
	{
		TeamPanel_Compose(out, maxlen, when, reward, both, lines, aim, progress);
	}
	while (TeamPanel_Size(out) > TEAM_PANEL_ROOM && TeamPanel_DropLine(lines, sizeof(lines)));
}
