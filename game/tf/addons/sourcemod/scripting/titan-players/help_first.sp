// titan-players: "Start here" and the First steps of a new player are one start
// (#2089): while they have steps left, the page points at them.

/** Is one of the First steps (titan-challenges/first_steps.sp) still open for `client`? */
static bool HelpFirst_Has(int client)
{
	if (!g_bApi)
	{
		return false;
	}
	char path[64];
	int count = TitanAPI_GetArrayLength(client, "challenges.items");
	for (int i = 0; i < count; i++)
	{
		int step = 0;
		Format(path, sizeof(path), "challenges.items.%d.firstStep", i);
		if (TitanAPI_GetInt(client, path, step) && step > 0)
		{
			return true;
		}
	}
	return false;
}

/** The last two lines of Start here. */
void HelpFirst_Draw(int client, Panel panel)
{
	bool first = HelpFirst_Has(client);
	panel.DrawText(first ? HELP_START_FIRST_1 : HELP_START_KEEP_1);
	panel.DrawText(first ? HELP_START_FIRST_2 : HELP_START_KEEP_2);
}
