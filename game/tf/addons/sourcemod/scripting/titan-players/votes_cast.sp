// titan-players: the ballot of the !votes menu (#117): the confirm screen, the
// request, and what the player reads about it. The menus are in votes_menu.sp.

/** Ticked options the confirm screen names one by one. */
#define VOTE_CONFIRM_ROWS 5

/** A ballot is on its way. */
static bool s_bVoteSending[MAXPLAYERS + 1];
/** The open votes of the last list this player has not voted on ("Next vote"). */
static ArrayList s_VoteNext[MAXPLAYERS + 1];

void VotesCast_OnDisconnect(int client)
{
	s_bVoteSending[client] = false;
	delete s_VoteNext[client];
}

/** A new list of votes is there. */
void VotesCast_NextClear(int client)
{
	delete s_VoteNext[client];
	s_VoteNext[client] = new ArrayList(ByteCountToCells(32));
}

void VotesCast_NextAdd(int client, const char[] id, bool voted)
{
	if (!voted)
	{
		s_VoteNext[client].PushString(id);
	}
}

/** The vote the player looks at is done: "Next vote" goes to another one. */
void VotesCast_NextDrop(int client)
{
	if (s_VoteNext[client] == null || (g_Vote[client].open && !g_Vote[client].voted))
	{
		return;
	}
	int index = s_VoteNext[client].FindString(g_Vote[client].id);
	if (index >= 0)
	{
		s_VoteNext[client].Erase(index);
	}
}

bool VotesCast_HasNext(int client)
{
	return s_VoteNext[client] != null && s_VoteNext[client].Length > 0;
}

void VotesCast_OpenNext(int client)
{
	if (!VotesCast_HasNext(client))
	{
		VotesMenu_AskList(client);
		return;
	}
	s_VoteNext[client].GetString(0, g_sVoteAsked[client], sizeof(g_sVoteAsked[]));
	VotesMenu_AskVote(client);
}

/** One picked option in full, several as a list, and that a vote is final. */
void VotesCast_Confirm(int client)
{
	char chosen[224], row[VOTE_ROW_LEN + 4];
	int picked = VotesMenu_Picked(client);
	int named = 0;
	VoteMenuOption option;
	for (int i = 0; i < g_Vote[client].options.Length && named < VOTE_CONFIRM_ROWS; i++)
	{
		g_Vote[client].options.GetArray(i, option);
		if (!option.picked)
		{
			continue;
		}
		named++;
		if (picked == 1)
		{
			Titan_WrapText(option.text, chosen, sizeof(chosen));
			break;
		}
		char text[VOTE_ROW_LEN];
		TitanMenu_Fit(text, sizeof(text), option.text);
		Format(row, sizeof(row), "%s%s", named > 1 ? "\n" : "", text);
		StrCat(chosen, sizeof(chosen), row);
	}
	if (picked > named)
	{
		Format(row, sizeof(row), "\nand %d more", picked - named);
		StrCat(chosen, sizeof(chosen), row);
	}
	Menu menu = new Menu(Menu_VoteConfirm);
	Titan_MenuTitle(menu, "Votes -> Your vote\n \n%s\n \n%s\n \nYou can not change your vote later.", g_Vote[client].title, chosen);
	menu.AddItem(VOTE_INFO_CAST, "Vote");
	menu.ExitBackButton = true;
	menu.Display(client, MENU_TIME_FOREVER);
}

public int Menu_VoteConfirm(Menu menu, MenuAction action, int client, int item)
{
	switch (action)
	{
		case MenuAction_Select:
		{
			VotesCast_Send(client);
		}
		case MenuAction_Cancel:
		{
			if (item == MenuCancel_ExitBack)
			{
				VotesMenu_ShowVote(client);
			}
		}
		case MenuAction_End:
		{
			delete menu;
		}
	}
	return 0;
}

/** The ballot goes to titan.tf, which answers with the vote and its results. */
static void VotesCast_Send(int client)
{
	if (s_bVoteSending[client])
	{
		Players_Reply(client, "Your last vote is still on its way. Try again in a moment.");
		return;
	}
	char steamId[24];
	if (!g_bApi || GetFeatureStatus(FeatureType_Native, "TitanAPI_Post") != FeatureStatus_Available
		|| !TitanAPI_GetSteamId64(client, steamId, sizeof(steamId)))
	{
		Players_Reply(client, "Service temporarily unavailable.");
		return;
	}
	JSONArray optionIds = new JSONArray();
	VoteMenuOption option;
	for (int i = 0; i < g_Vote[client].options.Length; i++)
	{
		g_Vote[client].options.GetArray(i, option);
		if (option.picked)
		{
			optionIds.PushString(option.id);
		}
	}
	JSONObject body = new JSONObject();
	body.SetString("steamId", steamId);
	body.SetString("voteId", g_Vote[client].id);
	body.Set("optionIds", optionIds);
	delete optionIds;
	s_bVoteSending[client] = true;
	strcopy(g_sVoteAsked[client], sizeof(g_sVoteAsked[]), g_Vote[client].id);
	Titan_ShowLoading(client, "Sending your vote");
	TitanAPI_Post("/vote-ballot", body, VotesCast_OnSent, GetClientUserId(client));
	delete body;
}

public void VotesCast_OnSent(int status, JSON body, const char[] error, any userId)
{
	int client = GetClientOfUserId(userId);
	if (client == 0)
	{
		return;
	}
	s_bVoteSending[client] = false;
	bool wanted = Titan_HideLoading(client);
	if (status == 200 && body != null)
	{
		VotesCast_Sent(client, view_as<JSONObject>(body), wanted);
		return;
	}
	if (status == 0 && StrEqual(error, "offline"))
	{
		Players_Reply(client, "titan.tf can not be reached now, so your vote was not sent. Please try again later.");
		if (wanted)
		{
			VotesMenu_ShowVote(client);
		}
		return;
	}
	char reason[128];
	VotesCast_Reason(body, reason, sizeof(reason));
	LogMessage("votes: %L could not vote (HTTP %d)", client, status);
	if (status >= 400 && status < 500 && reason[0] != '\0')
	{
		Players_Reply(client, "Your vote was not counted: %s.", reason);
	}
	else
	{
		// titan.tf may have counted it: the menu shows what it has.
		Players_Reply(client, "titan.tf did not confirm your vote. Look at the vote again to see if it counted.");
	}
	if (wanted)
	{
		VotesMenu_AskVote(client);
	}
}

static void VotesCast_Sent(int client, JSONObject answer, bool show)
{
	int payout = answer.GetInt("payout");
	if (payout > 0)
	{
		char credits[32];
		Titan_FormatCredits(payout, credits, sizeof(credits));
		Players_Reply(client, "Your vote is in. You got %s%s%s in credits for it.", C_GREEN2, credits, C_WHITE);
		TitanAPI_RefreshPlayer(client, "wallet");
	}
	else
	{
		Players_Reply(client, "Your vote is in.");
	}
	JSONObject vote = view_as<JSONObject>(answer.Get("vote"));
	if (vote == null)
	{
		return;
	}
	if (show)
	{
		VotesMenu_Read(client, vote);
		g_iVoteFirst[client] = 0;
		VotesMenu_ShowVote(client);
	}
	delete vote;
}

/** The server's reason in an error answer ({ error: { message } }), "" when none. */
static void VotesCast_Reason(JSON body, char[] out, int maxlen)
{
	out[0] = '\0';
	if (body == null || !view_as<JSONObject>(body).HasKey("error"))
	{
		return;
	}
	JSONObject reason = view_as<JSONObject>(view_as<JSONObject>(body).Get("error"));
	if (reason == null)
	{
		return;
	}
	if (!reason.GetString("message", out, maxlen))
	{
		out[0] = '\0';
	}
	delete reason;
	TitanAPI_SanitizeRemoteText(out, maxlen);
}
