// titan-quests: side panel blocks in Auto mode (#1419), drawn by titan-hud
// (optional) through TitanHud_OfferPanelLine. In Manual mode quests are not on
// the side panel.

#define PANEL_OWNER "quests"
#define PANEL_WRAP 34            // bytes per line, as the Team Contract objectives
#define PANEL_HERE_SECONDS 10.0  // the map part of "can progress here" is kept this long

bool g_bHud;

static bool s_bLocal[(MAXPLAYERS + 1) * QUESTS_MAX];
static float s_fLocalAt[MAXPLAYERS + 1];

/** The quests changed: check again where they can progress. */
void Panel_Forget(int client)
{
	s_fLocalAt[client] = 0.0;
}

static void Panel_CheckLocal(int client)
{
	float now = GetEngineTime();
	if (s_fLocalAt[client] > 0.0 && now - s_fLocalAt[client] < PANEL_HERE_SECONDS)
	{
		return;
	}
	s_fLocalAt[client] = now;
	for (int slot = 0; slot < QUESTS_MAX; slot++)
	{
		int index = Quest_Index(client, slot);
		s_bLocal[index] = g_Quest[index].used && g_Quest[index].filterReady
			&& Objective_IsLocal(g_QuestFilter[index], g_sServerType) && Law_CodeFitsMap(g_Quest[index].code);
	}
}

void Panel_Refresh(int client)
{
	if (!g_bHud || !QL_IsHuman(client) || !g_bLoaded[client]
		|| GetFeatureStatus(FeatureType_Native, "TitanHud_IsPanelAuto") != FeatureStatus_Available
		|| !TitanHud_IsPanelAuto(client))
	{
		return;
	}
	Panel_CheckLocal(client);
	int ranks[QUESTS_MAX] = { -1, ... };
	int tracked = TitanTracking_Count(client);
	char kind[16], id[40];
	for (int i = 0; i < tracked; i++)
	{
		if (!TitanTracking_At(client, i, kind, sizeof(kind), id, sizeof(id)) || !StrEqual(kind, "quest"))
		{
			continue;
		}
		for (int slot = 0; slot < QUESTS_MAX; slot++)
		{
			if (StrEqual(g_Quest[Quest_Index(client, slot)].id, id))
			{
				ranks[slot] = i;
			}
		}
	}
	int classBit = 1 << view_as<int>(TF2_GetPlayerClass(client));
	char text[256], name[96], have[16], goal[16];
	for (int slot = 0; slot < QUESTS_MAX; slot++)
	{
		int index = Quest_Index(client, slot);
		if (!g_Quest[index].used || g_Quest[index].completedLocal)
		{
			continue;
		}
		int classMask = g_QuestFilter[index].self.classMask;
		bool here = s_bLocal[index] && (classMask == 0 || (classMask & classBit) != 0);
		if (ranks[slot] < 0 && !here)
		{
			continue;
		}
		Titan_Wrap(g_Quest[index].description, name, sizeof(name), PANEL_WRAP, 2);
		QL_Number(g_Quest[index].progress, have, sizeof(have));
		QL_Number(g_Quest[index].goal, goal, sizeof(goal));
		FormatEx(text, sizeof(text), "%s\n%s/%s\n \n", name, have, goal);
		int percent = g_Quest[index].goal > 0
			? RoundToFloor(float(g_Quest[index].progress) * 100.0 / float(g_Quest[index].goal)) : 0;
		TitanHud_OfferPanelLine(client, PANEL_OWNER, g_Quest[index].id, ranks[slot], percent, here, text);
	}
}
