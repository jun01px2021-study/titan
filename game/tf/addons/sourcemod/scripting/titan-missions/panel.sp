// titan-missions: the one side panel of every team contract (#1588): the goal
// contract (hud.sp), the side objectives, the races, target elimination, the
// quiz and the quick kinds (sidequest-hud.sp) all draw this block. The layout
// is in panel-pure.sp.

/**
 * The block of one contract. `id` names the reward, `both` puts "Both teams"
 * above the objective. Key hint safe: no "%", whole UTF-8 (#1307).
 */
void TeamPanel_Build(char[] out, int maxlen, const char[] when, const char[] id, bool both, const char[] objective, const char[] goal, const char[] progress)
{
	char reward[48] = "";
	char status[160] = "";
	Contract_RewardText(id, reward, sizeof(reward));
	// "Pick your answer in the menu" and "2 of 5 right" (#1663) are two parts: an empty line stays between them.
	int gap = StrContains(progress, "\n \n");
	if (gap == -1)
	{
		Titan_Wrap(progress, status, sizeof(status), TEAM_PANEL_WRAP, 4);
	}
	else
	{
		char part[160];
		strcopy(part, gap + 1 < sizeof(part) ? gap + 1 : sizeof(part), progress);
		Titan_Wrap(part, status, sizeof(status), TEAM_PANEL_WRAP, 4);
		StrCat(status, sizeof(status), "\n \n");
		Titan_Wrap(progress[gap + 3], part, sizeof(part), TEAM_PANEL_WRAP, 1);
		StrCat(status, sizeof(status), part);
	}
	TeamPanel_Layout(out, maxlen, when, reward, both, objective, goal, status);
	Titan_HintSafe(out, maxlen);
}

/** The server log's line of what players read, " | " between the lines. */
void TeamPanel_Log(const char[] id, const char[] block)
{
	char text[512];
	strcopy(text, sizeof(text), block);
	TrimString(text);
	ReplaceString(text, sizeof(text), "\n", " | ");
	LogMessage("Team contract %s panel (%d of %d bytes): %s", id, TeamPanel_Size(block), TEAM_PANEL_ROOM, text);
}
