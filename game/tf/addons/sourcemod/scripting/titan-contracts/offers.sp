// titan-contracts: the detail of a limited timed contract and its confirm menu
// (legacy titan/contract/contracker_limited.sp, the confirm menu of accept.sp).
// GET /contracts/offers/:contractId (objectives and rewards) is the same for
// every player, so the answers are kept here in memory, asked ahead when the
// list opens (offers_list.sp), and the menu draws from them at once; one older
// than CONTRACT_OFFERS_FRESH asks again in the background and redraws the open
// menu if the answer changed (#41).

/* ------------------------------- detail memory ------------------------------ */

#define OFFERS_DETAILS_MAX 64

/** One /contracts/offers/:contractId answer (s_Details, by contractId). */
enum struct OfferDetail
{
	JSONObject json;  // own copy; null = not on the market (or not answered yet)
	int hash;
	float at;         // answered at (GetEngineTime), 0.0 = nothing to show yet
	float asked;      // in flight since, 0.0 = none
}

static StringMap s_Details;

/** Also hashes the offer rows (offers_list.sp). */
int Offers_Hash(int hash, const char[] text)
{
	for (int i = 0; text[i] != '\0'; i++)
	{
		hash = hash * 31 + text[i];
	}
	return hash;
}

static void Offers_ClearDetails()
{
	if (s_Details == null)
	{
		return;
	}
	StringMapSnapshot keys = s_Details.Snapshot();
	char contractId[32];
	OfferDetail entry;
	for (int i = 0; i < keys.Length; i++)
	{
		keys.GetKey(i, contractId, sizeof(contractId));
		if (s_Details.GetArray(contractId, entry, sizeof(entry)))
		{
			delete entry.json;
		}
	}
	delete keys;
	s_Details.Clear();
}

/** OnPluginEnd (Offers_Free): free the details. */
void Offers_FreeDetails()
{
	Offers_ClearDetails();
	delete s_Details;
}

/* ---------------------------------- detail ---------------------------------- */

/** From memory when this contract was answered before (prefetched by the list), else wait as before. */
void Offers_Detail(int client)
{
	float started = GetEngineTime();
	OfferDetail entry;
	if (s_Details != null && s_Details.GetArray(g_sDetailContract[client], entry, sizeof(entry)) && entry.at > 0.0)
	{
		g_iWaiting[client] = CONTRACT_VIEW_NONE;
		Titan_ResetLoading(client);
		Offers_DrawDetail(client, entry.json, false);
		TitanPerf_Log("contract-detail", "cache", started);
		Offers_FetchDetail(g_sDetailContract[client]);
		return;
	}
	if (!g_bApi)
	{
		Offers_DrawDetail(client, null, false);
		return;
	}
	g_iWaiting[client] = CONTRACT_VIEW_DETAIL;
	g_fWaitingAt[client] = started;
	Titan_ShowLoading(client, "Loading Contract");
	Offers_FetchDetail(g_sDetailContract[client]);
}

/** Ask one contract's detail in the background unless it is fresh or already asked. */
void Offers_FetchDetail(const char[] contractId)
{
	if (!g_bApi || contractId[0] == '\0')
	{
		return;
	}
	if (s_Details == null)
	{
		s_Details = new StringMap();
	}
	OfferDetail entry;
	float now = GetEngineTime();
	if (s_Details.GetArray(contractId, entry, sizeof(entry)))
	{
		if ((entry.asked > 0.0 && now - entry.asked < CONTRACT_REQUEST_TIMEOUT)
			|| (entry.at > 0.0 && now - entry.at < float(CONTRACT_OFFERS_FRESH)))
		{
			return;
		}
	}
	else
	{
		if (s_Details.Size >= OFFERS_DETAILS_MAX)
		{
			Offers_ClearDetails(); // contracts come and go: start over rather than grow
		}
		entry.json = null;
		entry.hash = 0;
		entry.at = 0.0;
	}
	entry.asked = now;
	s_Details.SetArray(contractId, entry, sizeof(entry));
	DataPack pack = new DataPack();
	pack.WriteString(contractId);
	char path[64];
	Format(path, sizeof(path), "/contracts/offers/%s", contractId);
	TitanAPI_Get(path, null, Offers_OnDetail, pack, CONTRACT_OFFERS_CACHE, 0, CONTRACT_OFFERS_FRESH);
}

public void Offers_OnDetail(int httpStatus, JSON body, const char[] error, any data)
{
	DataPack pack = view_as<DataPack>(data);
	pack.Reset();
	char contractId[32];
	pack.ReadString(contractId, sizeof(contractId));
	delete pack;
	if (s_Details == null)
	{
		s_Details = new StringMap();
	}
	OfferDetail entry;
	if (!s_Details.GetArray(contractId, entry, sizeof(entry)))
	{
		entry.json = null;
		entry.hash = 0;
		entry.at = 0.0;
		entry.asked = 0.0;
	}
	if (entry.asked > 0.0)
	{
		TitanPerf_Log("contract-detail", "bg", entry.asked);
	}
	entry.asked = 0.0;
	// What the players see: this answer, or null = "not available right now" (as before).
	JSONObject detail = null;
	bool changed = false;
	if (httpStatus == 200 && body != null)
	{
		detail = view_as<JSONObject>(body);
		// Own copy (the body is titan-api's), hashed to tell a changed answer.
		static char s_Json[16384];
		JSONObject copy = null;
		int hash = 0;
		if (body.ToString(s_Json, sizeof(s_Json), JSON_COMPACT | JSON_SORT_KEYS))
		{
			hash = Offers_Hash(0, s_Json);
			copy = JSONObject.FromString(s_Json);
		}
		changed = entry.json == null || hash != entry.hash;
		delete entry.json;
		entry.json = copy;
		entry.hash = hash;
		entry.at = copy != null ? GetEngineTime() : 0.0;
	}
	else if (httpStatus >= 400 && httpStatus < 500)
	{
		// Gone from the market: remembered, so the menu says so at once.
		changed = entry.json != null;
		delete entry.json;
		entry.hash = 0;
		entry.at = GetEngineTime();
	}
	else
	{
		detail = entry.json; // offline: the last answer, if any
	}
	s_Details.SetArray(contractId, entry, sizeof(entry));
	for (int client = 1; client <= MaxClients; client++)
	{
		if (!StrEqual(g_sDetailContract[client], contractId))
		{
			continue;
		}
		if (g_iWaiting[client] == CONTRACT_VIEW_DETAIL)
		{
			g_iWaiting[client] = CONTRACT_VIEW_NONE;
			if (Titan_HideLoading(client))
			{
				Offers_DrawDetail(client, detail, false);
				TitanPerf_Log("contract-detail", "api", g_fWaitingAt[client]);
			}
		}
		else if (changed && g_hShown[client] != null && g_iShown[client] == CONTRACT_VIEW_DETAIL)
		{
			Offers_DrawDetail(client, detail, true);
		}
	}
}

static void Offers_Block(JSONObject detail, const char[] key, bool score, char[] out, int maxlen)
{
	out[0] = '\0';
	JSONArray list = detail.HasKey(key) ? view_as<JSONArray>(detail.Get(key)) : null;
	char text[128], number[16];
	for (int i = 0; list != null && i < list.Length; i++)
	{
		JSONObject row = view_as<JSONObject>(list.Get(i));
		if (row == null)
		{
			continue;
		}
		if (StrEqual(key, "tasks"))
		{
			row.GetString("name", text, sizeof(text));
			TitanAPI_SanitizeRemoteText(text, sizeof(text));
			Objective_Number(row.GetInt("goal"), number, sizeof(number));
			Format(out, maxlen, score ? "%s%s   ∟ %s +%s CP" : "%s%s   ∟ %s (%s)", out, out[0] == '\0' ? "" : "\n", text, number);
		}
		else
		{
			row.GetString("label", text, sizeof(text));
			TitanAPI_SanitizeRemoteText(text, sizeof(text));
			Format(out, maxlen, "%s%s   ∟ %s", out, out[0] == '\0' ? "" : "\n", text);
		}
		delete row;
	}
	delete list;
}

/** detail: the answer (memory or a callback body); null = not available. quiet: background redraw. */
static void Offers_DrawDetail(int client, JSONObject detail, bool quiet)
{
	Menu menu = new Menu(Offers_DetailHandler);
	if (!quiet)
	{
		EmitSoundToClient(client, SND_QUEST_ALERT);
	}
	if (detail == null)
	{
		Titan_MenuTitle(menu, "Contract Details\n \n");
		menu.AddItem("", "This contract is not available right now.\n    Check back later.");
		menu.ExitBackButton = true;
		if (menu.Display(client, MENU_TIME_FOREVER))
		{
			Offers_Shown(client, menu, CONTRACT_VIEW_DETAIL);
		}
		return;
	}
	char name[96], description[192], author[64], stars[32], expires[32], offerId[32];
	detail.GetString("name", name, sizeof(name));
	detail.GetString("description", description, sizeof(description));
	detail.GetString("author", author, sizeof(author));
	detail.GetString("offerId", offerId, sizeof(offerId));
	TitanAPI_SanitizeRemoteText(name, sizeof(name));
	TitanAPI_SanitizeRemoteText(description, sizeof(description));
	TitanAPI_SanitizeRemoteText(author, sizeof(author));
	Objective_Stars(detail.GetInt("level"), stars, sizeof(stars));
	Objective_TimeToString(detail.GetInt("expiresAt") - Contracts_Now(), expires, sizeof(expires));
	// Class contracts: the rank and what it takes (staff tune it on the site).
	char rank[24], stamp[8], requirement[96], rankBlock[160];
	rankBlock[0] = '\0';
	if (Format_Rank(detail, rank, sizeof(rank), stamp, sizeof(stamp)))
	{
		requirement[0] = '\0';
		if (detail.HasKey("rankRequirement") && !detail.IsNull("rankRequirement"))
		{
			detail.GetString("rankRequirement", requirement, sizeof(requirement));
			TitanAPI_SanitizeRemoteText(requirement, sizeof(requirement));
		}
		Format(rankBlock, sizeof(rankBlock), "Rank\n%s%s%s\n \n", rank, requirement[0] == '\0' ? "" : "\n", requirement);
	}
	Titan_MenuTitle(menu, "%s\n \n%s\n- %s\n \n%sDifficulty\n%s\n \nExpires In\n%s\n \n", name, description, author, rankBlock, stars, expires);

	char kind[16], block[1024], text[1100];
	detail.GetString("kind", kind, sizeof(kind));
	bool score = StrEqual(kind, "score");
	Offers_Block(detail, "tasks", score, block, sizeof(block));
	if (score)
	{
		char goal[16];
		Objective_Number(detail.GetInt("goal"), goal, sizeof(goal));
		Format(text, sizeof(text), "Scoring Objectives (0/%s CP)\n%s\n \n", goal, block);
	}
	else
	{
		Format(text, sizeof(text), "Objectives\n%s\n \n", block);
	}
	menu.AddItem("", text, ITEMDRAW_DISABLED);

	Offers_Block(detail, "rewards", false, block, sizeof(block));
	Format(text, sizeof(text), "Rewards\n%s\n \n", block[0] == '\0' ? "   There are no rewards." : block);
	menu.AddItem("", text, ITEMDRAW_DISABLED);

	int timeLimit = detail.GetInt("timeLimit");
	char end[32], due[32], zone[16], line[256];
	int zoneOffset = Titan_PlayerZone(client, zone, sizeof(zone));
	Titan_FormatZoneWeekdayTime(GetTime() + timeLimit, zoneOffset, end, sizeof(end));
	Objective_TimeToString(timeLimit, due, sizeof(due));
	bool busy = g_Contract[client].active;
	Format(line, sizeof(line), "Activate Contract%s\n   Due %s %s if taken now\n   (%s to finish)", busy ? " (already on a contract!)" : "", end, zone, due);
	char info[72];
	Format(info, sizeof(info), "%s|%s", g_sDetailContract[client], offerId);
	menu.AddItem(info, line, busy ? ITEMDRAW_DISABLED : ITEMDRAW_DEFAULT);
	menu.ExitBackButton = true;
	if (menu.Display(client, MENU_TIME_FOREVER))
	{
		Offers_Shown(client, menu, CONTRACT_VIEW_DETAIL);
	}
}

public int Offers_DetailHandler(Menu menu, MenuAction action, int client, int param)
{
	if (action == MenuAction_Select)
	{
		char info[72];
		menu.GetItem(param, info, sizeof(info));
		if (info[0] != '\0')
		{
			Offers_Confirm(client, info);
		}
		else
		{
			Offers_List(client);
		}
	}
	else if (action == MenuAction_Cancel && param == MenuCancel_ExitBack)
	{
		Offers_List(client);
	}
	else if (action == MenuAction_End)
	{
		Offers_Closed(menu);
		delete menu;
	}
	return 0;
}

/** Legacy ConTracker_ViewLimitedTimedContracts_DetailActions. */
void Offers_Confirm(int client, const char[] info)
{
	Menu menu = new Menu(Offers_ConfirmHandler);
	Titan_MenuTitle(menu, "Are you sure you want to activate this contract?\n \n");
	EmitSoundToClient(client, SND_CYOA_OPEN);
	char line[256], charge[16];
	Titan_FormatCredits(RoundFloat(CONTRACT_OVERDUE_CHARGE * 100.0), charge, sizeof(charge));
	Format(line, sizeof(line), "Activate Contract & Confirm\n  - Reduced rewards for late completion\n  - Penalty charges for cancelling the contract\n  - %s++ base charge 2 days after due\n \n", charge);
	menu.AddItem(info, line);
	menu.AddItem("Cancel", "Cancel");
	menu.ExitBackButton = false;
	menu.Display(client, MENU_TIME_FOREVER);
}

public int Offers_ConfirmHandler(Menu menu, MenuAction action, int client, int param)
{
	if (action == MenuAction_Select)
	{
		char info[72];
		menu.GetItem(param, info, sizeof(info));
		if (param == 0)
		{
			char parts[2][32];
			ExplodeString(info, "|", parts, sizeof(parts), sizeof(parts[]));
			Actions_Accept(client, parts[0], parts[1]);
		}
		else
		{
			Offers_List(client);
		}
	}
	else if (action == MenuAction_End)
	{
		delete menu;
	}
	return 0;
}
