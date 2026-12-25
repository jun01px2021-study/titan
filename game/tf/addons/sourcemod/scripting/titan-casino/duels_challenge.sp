// titan-casino duels: the challenger's setup. `!coinbet` / `!rpsbet <coins>`
// (without a number the stake menu, stakes.sp), the opponent list (only players
// with enough Lucky Coins), the side and (rps) the bluff, then
// `casino.duel.create`, which escrows the stake.

float g_DuelCreateAt[MAXPLAYERS + 1];   // GetEngineTime() of the create press (perf log)
float g_DuelAcceptAt[MAXPLAYERS + 1];   // GetEngineTime() of the accept press (perf log)

public Action Command_CoinBet(int client, int args)
{
	Action gate;
	if (!TitanArcade_Command(client, gate))
	{
		return gate;
	}
	float startedAt = GetEngineTime();
	Duels_SetBet(client, Duel_Coinflip);
	TitanPerf_Log("coinbet", "cache", startedAt);
	return Plugin_Handled;
}

public Action Command_RpsBet(int client, int args)
{
	Action gate;
	if (!TitanArcade_Command(client, gate))
	{
		return gate;
	}
	float startedAt = GetEngineTime();
	Duels_SetBet(client, Duel_Rps);
	TitanPerf_Log("rpsbet", "cache", startedAt);
	return Plugin_Handled;
}

/** How long a sent challenge may wait for its answer before a new one replaces it. */
#define DUEL_CREATE_WAIT 10.0

/** The stake typed after the command, or the stake menu without one. */
void Duels_SetBet(int client, DuelGame game)
{
	if (!Casino_IsHuman(client))
	{
		return;
	}
	char amount[32];
	GetCmdArgString(amount, sizeof(amount));
	TrimString(amount);
	int coins = 0;
	if (amount[0] == '\0')
	{
		Stakes_Show(client, Stakes_OfDuel(game));
	}
	else if (!Casino_ParseCoins(amount, coins) || coins > DUEL_MAX_COINS)
	{
		Casino_Reply(client, "Play for 0 (just for fun) to 100,000 Lucky Coins. (eg. !%sbet 25)", game == Duel_Coinflip ? "coin" : "rps");
	}
	else
	{
		Duels_StartBet(client, game, coins);
	}
}

/** A stake was typed or picked: the opponent list. An open battle is cancelled first (#2029). */
void Duels_StartBet(int client, DuelGame game, int coins)
{
	if (coins > Casino_LuckyCoins(client))
	{
		Casino_Reply(client, "You do not have that many Lucky Coins. You get more by playing on our servers.");
		return;
	}
	if (g_DuelSetup[client].pending && GetEngineTime() - g_DuelCreateAt[client] < DUEL_CREATE_WAIT)
	{
		// Its answer still needs the setup below: a new one now would mix the two up.
		Casino_Reply(client, "Your challenge is still being sent. Please try again in a moment.");
		return;
	}
	if (g_Duel[client].role != Role_None && !g_Duel[client].pending)
	{
		Casino_Reply(client, "Your open %s battle is cancelled. Pick an opponent for the new one.", g_Duel[client].game == Duel_Coinflip ? "coinflip" : "rps");
		Duels_EmitCancel(client, "cancelled");
	}
	Duels_ClearSetup(client);
	g_DuelSetup[client].game = game;
	g_DuelSetup[client].betCoins = coins;
	Stakes_Remember(client, Stakes_OfDuel(game), coins);
	Duels_ShowSelectPlayer(client);
}

/** The picked opponent, or 0 (and the challenger told) when they left. */
static int Duels_SetupTarget(int client)
{
	int target = GetClientOfUserId(g_DuelSetup[client].targetUserId);
	if (target == 0)
	{
		Casino_Reply(client, "The target has left the server and is no longer valid.");
	}
	return target;
}

/** "Name (25 min)", or the name alone under a minute; a long name is cut so the time still fits. */
static void Duels_TogetherLabel(const char[] name, int seconds, char[] label, int size)
{
	int minutes = seconds / 60;
	char played[24];
	if (minutes >= 60)
	{
		Format(played, sizeof(played), " (%dh %dm)", minutes / 60, minutes % 60);
	}
	else if (minutes >= 1)
	{
		Format(played, sizeof(played), " (%d min)", minutes);
	}
	TitanMenu_Fit(label, size, name, TITAN_MENU_WIDTH - strlen(played));
	StrCat(label, size, played);
}

static void Duels_ShowSelectPlayer(int client)
{
	DuelGame game = g_DuelSetup[client].game;
	char stake[40];
	Duels_StakeText(g_DuelSetup[client].betCoins, stake, sizeof(stake));
	Menu menu = new Menu(Duels_SelectPlayerHandler, MenuAction_Select | MenuAction_Cancel | MenuAction_End);
	Titan_MenuTitle(menu, "%s -> Start a Battle\nfor %s\n(only players with enough Lucky Coins\nwill appear here)\nIn brackets: time played together\n \n", game == Duel_Coinflip ? "Coinflip" : "RPS", stake);
	// The players you have played with longest on this server come first
	// (#1056): the in-game side of "people you played with lately".
	int targets[MAXPLAYERS + 1];
	int together[MAXPLAYERS + 1];
	int count = 0;
	int mine = RoundToFloor(GetClientTime(client));
	for (int i = 1; i <= MaxClients; i++)
	{
		if (i == client || !Casino_IsHuman(i) || Duels_InDuel(i))
		{
			continue;
		}
		if (Casino_LuckyCoins(i) < g_DuelSetup[client].betCoins)
		{
			continue;
		}
		int theirs = RoundToFloor(GetClientTime(i));
		int seconds = theirs < mine ? theirs : mine;
		// Insertion sort, longest together first (a server holds few players).
		int at = count;
		while (at > 0 && together[at - 1] < seconds)
		{
			targets[at] = targets[at - 1];
			together[at] = together[at - 1];
			at--;
		}
		targets[at] = i;
		together[at] = seconds;
		count++;
	}
	char id[16], name[MAX_NAME_LENGTH], label[MAX_NAME_LENGTH + 32];
	for (int n = 0; n < count; n++)
	{
		int i = targets[n];
		IntToString(GetClientUserId(i), id, sizeof(id));
		GetClientName(i, name, sizeof(name));
		Duels_TogetherLabel(name, together[n], label, sizeof(label));
		menu.AddItem(id, label);
	}
	if (menu.ItemCount == 0)
	{
		menu.AddItem("", "No one is eligible for this battle.", ITEMDRAW_DISABLED);
	}
	menu.ExitBackButton = true;
	menu.Display(client, MENU_TIME_FOREVER);
}

public int Duels_SelectPlayerHandler(Menu menu, MenuAction action, int client, int param)
{
	switch (action)
	{
		case MenuAction_Select:
		{
			char info[16];
			menu.GetItem(param, info, sizeof(info));
			int target = GetClientOfUserId(StringToInt(info));
			if (!Casino_IsHuman(target))
			{
				Casino_Reply(client, "The target has left the server and is no longer valid.");
				Duels_ShowSelectPlayer(client);
			}
			else if (Duels_InDuel(target))
			{
				Casino_Reply(client, "The target is in another %s battle session.", g_DuelSetup[client].game == Duel_Coinflip ? "coinflip" : "RPS");
				Duels_ShowSelectPlayer(client);
			}
			else
			{
				g_DuelSetup[client].targetUserId = GetClientUserId(target);
				Duels_ShowChoice(client);
			}
		}
		case MenuAction_Cancel:
		{
			if (param == MenuCancel_ExitBack)
			{
				Stakes_Show(client, Stakes_OfDuel(g_DuelSetup[client].game));
			}
		}
		case MenuAction_End:
		{
			delete menu;
		}
	}
	return 0;
}

static void Duels_ShowChoice(int client)
{
	int target = Duels_SetupTarget(client);
	if (target == 0)
	{
		return;
	}
	char stake[40];
	Duels_StakeText(g_DuelSetup[client].betCoins, stake, sizeof(stake));
	Menu menu = new Menu(Duels_ChoiceHandler);
	Titan_MenuTitle(menu, "%s Battle\nwith %N (%s)\n \n", g_DuelSetup[client].game == Duel_Coinflip ? "Coinflip" : "Betrayal RPS", target, stake);
	Duels_AddChoiceItems(menu, g_DuelSetup[client].game);
	menu.ExitBackButton = true;
	menu.Display(client, MENU_TIME_FOREVER);
}

public int Duels_ChoiceHandler(Menu menu, MenuAction action, int client, int param)
{
	if (action == MenuAction_End)
	{
		delete menu;
	}
	else if (action == MenuAction_Cancel && param == MenuCancel_ExitBack && Casino_IsHuman(client))
	{
		Duels_ShowSelectPlayer(client); // one step back, the stake stays
	}
	else if (action == MenuAction_Select)
	{
		char info[4];
		menu.GetItem(param, info, sizeof(info));
		g_DuelSetup[client].choice = StringToInt(info);
		if (g_DuelSetup[client].game == Duel_Coinflip)
		{
			Duels_EmitCreate(client, 0);
		}
		else
		{
			Duels_ShowBluff(client);
		}
	}
	return 0;
}

static void Duels_ShowBluff(int client)
{
	int target = Duels_SetupTarget(client);
	if (target == 0)
	{
		return;
	}
	char stake[40];
	Duels_StakeText(g_DuelSetup[client].betCoins, stake, sizeof(stake));
	Menu menu = new Menu(Duels_BluffHandler);
	Titan_MenuTitle(menu, "Betrayal RPS Battle\nwith %N (%s)\n(now this time tell your opponent what\nyou have chosen.. trick them or not?)\n \n", target, stake);
	menu.AddItem("0", "Skip");
	Duels_AddChoiceItems(menu, Duel_Rps);
	menu.ExitBackButton = true;
	menu.Display(client, MENU_TIME_FOREVER);
}

public int Duels_BluffHandler(Menu menu, MenuAction action, int client, int param)
{
	if (action == MenuAction_End)
	{
		delete menu;
	}
	else if (action == MenuAction_Cancel && param == MenuCancel_ExitBack && Casino_IsHuman(client))
	{
		Duels_ShowChoice(client);
	}
	else if (action == MenuAction_Select)
	{
		char info[4];
		menu.GetItem(param, info, sizeof(info));
		Duels_EmitCreate(client, StringToInt(info));
	}
	return 0;
}

static void Duels_EmitCreate(int client, int bluff)
{
	int target = Duels_SetupTarget(client);
	if (target == 0)
	{
		return;
	}
	char targetSteamId[32];
	if (!TitanAPI_GetSteamId64(target, targetSteamId, sizeof(targetSteamId)))
	{
		Casino_Reply(client, "The target has left the server and is no longer valid.");
		return;
	}
	if (!Casino_RequireOnline(client))
	{
		return;
	}
	bool coin = g_DuelSetup[client].game == Duel_Coinflip;
	JSONObject payload = new JSONObject();
	payload.SetString("game", coin ? "coinflip" : "rps");
	payload.SetString("opponentSteamId", targetSteamId);
	payload.SetInt("stakeCoins", g_DuelSetup[client].betCoins);
	payload.SetString("choice", coin ? g_sCoinSides[g_DuelSetup[client].choice] : g_sRpsKeys[g_DuelSetup[client].choice]);
	if (!coin && bluff >= 1 && bluff <= 3)
	{
		payload.SetString("claimedChoice", g_sRpsKeys[bluff]);
	}
	char eventId[80];
	if (Casino_Emit(client, TITAN_EV_CASINO_DUEL_CREATE, payload, TITAN_EV_CASINO_DUEL_CREATE_FLAGS, eventId, sizeof(eventId)))
	{
		g_DuelSetup[client].pending = true;
		g_DuelCreateAt[client] = GetEngineTime();
		// Instant feedback; the server escrows the stake and the result opens the opponent's menu.
		char targetName[TITAN_CHAT_NAME_BYTES];
		Casino_Name(target, targetName, sizeof(targetName));
		Casino_Reply(client, "Sending your challenge to %s…", targetName);
	}
	delete payload;
}
