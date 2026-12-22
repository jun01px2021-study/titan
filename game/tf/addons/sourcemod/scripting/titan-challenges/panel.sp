// titan-challenges: side panel lines (legacy titan/panel.sp pinned-challenge
// block): tracked challenges that can progress on this map, with progress and
// time left, in the order of the player's tracked list (#748, the `tracking`
// section; `pinned` mirrors it). Drawn by titan-hud (optional) through
// TitanHud_SetPanelLine.

#define PANEL_OWNER "challenges"

void Panel_Refresh(int client)
{
	if (!g_bHud || !Challenges_IsHuman(client))
	{
		return;
	}
	char text[1024];
	text[0] = '\0';
	int top = -1;
	int count = g_bApi ? TitanTracking_Count(client) : -1;
	if (count < 0)
	{
		// No `tracking` section yet: the pinned ones, as before #748.
		for (int i = 0; i < Cache_Count(client); i++)
		{
			ChallengeSlot slot;
			g_hSlots[client].GetArray(i, slot, sizeof(slot));
			if (slot.pinned && Panel_Add(client, slot, text, sizeof(text)))
			{
				top = 0;
			}
		}
	}
	else
	{
		char kind[16], id[40];
		for (int i = 0; i < count; i++)
		{
			ChallengeSlot slot;
			if (TitanTracking_At(client, i, kind, sizeof(kind), id, sizeof(id)) && StrEqual(kind, "challenge")
				&& Cache_Find(client, id, slot) != -1 && Panel_Add(client, slot, text, sizeof(text)) && top == -1)
			{
				top = i;
			}
		}
	}
	// A changed place leaves the old line behind: clear first.
	TitanHud_ClearPanel(client, PANEL_OWNER);
	if (top >= 0)
	{
		TitanHud_SetPanelLine(client, PANEL_OWNER, TITAN_TRACK_ORDER(top), text);
	}
}

/** Append one challenge block if it can progress here and is still running. */
static bool Panel_Add(int client, ChallengeSlot slot, char[] text, int maxlen)
{
	if (!slot.local)
	{
		return false;
	}
	char progress[16], goal[16], left[32];
	int now = g_bApi ? TitanAPI_Now() : GetTime();
	Objective_Number(Challenges_Current(client, slot), progress, sizeof(progress));
	Objective_Number(slot.goal, goal, sizeof(goal));
	if (slot.expiresAt > 0 && slot.expiresAt > now)
	{
		Objective_TimeToString(slot.expiresAt - now, left, sizeof(left));
		Format(text, maxlen, "%s%s\n%s/%s\n(%s)\n \n", text, slot.name, progress, goal, left);
		return true;
	}
	if (slot.expiresAt == 0)
	{
		Format(text, maxlen, "%s%s\n%s/%s\n \n", text, slot.name, progress, goal);
		return true;
	}
	return false;
}
