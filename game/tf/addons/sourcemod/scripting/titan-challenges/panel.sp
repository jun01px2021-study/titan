// titan-challenges: side panel lines (legacy titan/panel.sp pinned-challenge
// block): tracked challenges that can progress on this map, with progress and
// time left, in the order of the player's tracked list (#748, the `tracking`
// section; `pinned` mirrors it). Drawn by titan-hud (optional) through
// TitanHud_SetPanelLine. On an Auto panel (#1419) every tracked challenge and
// the few closest to complete here are offered instead, one block each.

#define PANEL_OWNER "challenges"
#define PANEL_AUTO_PICKS 6     // untracked challenges offered to an Auto panel

void Panel_Refresh(int client)
{
	if (!g_bHud || !Challenges_IsHuman(client))
	{
		return;
	}
	if (GetFeatureStatus(FeatureType_Native, "TitanHud_IsPanelAuto") == FeatureStatus_Available
		&& TitanHud_IsPanelAuto(client))
	{
		TitanHud_ClearPanel(client, PANEL_OWNER);
		Panel_Offer(client);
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

/** Can it progress in this mode, on this map and with the player's class? */
static bool Panel_IsHere(int client, ChallengeSlot slot)
{
	return slot.local
		&& (slot.classMask == 0 || (slot.classMask & (1 << view_as<int>(TF2_GetPlayerClass(client)))) != 0);
}

/** How far a challenge is, 0 to 100. */
static int Panel_Percent(int current, int goal)
{
	return goal > 0 ? RoundToFloor(float(current) * 100.0 / float(goal)) : 0;
}

/** Offer one challenge to the Auto panel, `rank` as in the tracked list (-1 = untracked). */
static void Panel_OfferSlot(int client, ChallengeSlot slot, int rank, bool here)
{
	char text[256];
	text[0] = '\0';
	if (Panel_Block(client, slot, text, sizeof(text)))
	{
		int percent = Panel_Percent(Challenges_Current(client, slot), slot.goal);
		TitanHud_OfferPanelLine(client, PANEL_OWNER, slot.id, rank, percent, here, text);
	}
}

/**
 * The Auto panel (#1419): the tracked challenges and the untracked ones closest
 * to complete that can progress here. titan-hud ranks them with the rest.
 */
static void Panel_Offer(int client)
{
	ChallengeSlot slot;
	int tracked[TITAN_TRACK_MAX];
	int trackedCount = 0;
	int count = g_bApi ? TitanTracking_Count(client) : 0;
	char kind[16], id[40];
	for (int i = 0; i < count && trackedCount < TITAN_TRACK_MAX; i++)
	{
		if (!TitanTracking_At(client, i, kind, sizeof(kind), id, sizeof(id)) || !StrEqual(kind, "challenge"))
		{
			continue;
		}
		int index = Cache_Find(client, id, slot);
		if (index != -1)
		{
			tracked[trackedCount++] = index;
			Panel_OfferSlot(client, slot, i, Panel_IsHere(client, slot));
		}
	}
	// The best few by the snapshot's progress: no titan-api call per challenge.
	int picks[PANEL_AUTO_PICKS], percents[PANEL_AUTO_PICKS];
	int picked = 0;
	int now = g_bApi ? TitanAPI_Now() : GetTime();
	for (int i = 0; i < Cache_Count(client); i++)
	{
		g_hSlots[client].GetArray(i, slot, sizeof(slot));
		if (slot.completing || slot.progress >= slot.goal || (slot.expiresAt != 0 && slot.expiresAt <= now)
			|| !Panel_IsHere(client, slot))
		{
			continue;
		}
		bool listed = false;
		for (int t = 0; t < trackedCount; t++)
		{
			listed = listed || tracked[t] == i;
		}
		int percent = Panel_Percent(slot.progress, slot.goal);
		if (listed || (picked == PANEL_AUTO_PICKS && percent <= percents[picked - 1]))
		{
			continue;
		}
		int at = picked < PANEL_AUTO_PICKS ? picked++ : picked - 1;
		while (at > 0 && percents[at - 1] < percent)
		{
			picks[at] = picks[at - 1];
			percents[at] = percents[at - 1];
			at--;
		}
		picks[at] = i;
		percents[at] = percent;
	}
	for (int i = 0; i < picked; i++)
	{
		g_hSlots[client].GetArray(picks[i], slot, sizeof(slot));
		Panel_OfferSlot(client, slot, -1, true);
	}
}

/** Append one challenge block if it can progress here and is still running. */
static bool Panel_Add(int client, ChallengeSlot slot, char[] text, int maxlen)
{
	return slot.local && Panel_Block(client, slot, text, maxlen);
}

/** Append the block of one challenge that is still running. */
static bool Panel_Block(int client, ChallengeSlot slot, char[] text, int maxlen)
{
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
