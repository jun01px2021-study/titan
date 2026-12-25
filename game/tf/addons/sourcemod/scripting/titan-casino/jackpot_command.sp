// titan-casino: !jackpot and the jackpot menu entry (legacy titan/casino/jackpot.sp).
// Every answer to a deposit command is local (the round kept in memory by
// jackpot.sp, the player's Lucky Coins); only the escrowed deposit itself
// (Jackpot_Deposit) waits on the server.

#define JACKPOT_MAX_COINS 100000

public Action Command_Jackpot(int client, int args)
{
	Action gate;
	if (!TitanArcade_Command(client, gate))
	{
		return gate;
	}
	char amount[32];
	GetCmdArgString(amount, sizeof(amount));
	TrimString(amount);
	Jackpot_Command(client, amount);
	return Plugin_Handled;
}

/** Enter with `amount` Lucky Coins; an empty one opens the stake menu (stakes.sp). */
void Jackpot_Command(int client, const char[] amount)
{
	if (!Casino_IsHuman(client))
	{
		return;
	}
	// Every answer below is local; only the deposit itself waits on the server.
	float startedAt = GetEngineTime();
	bool sent = false;
	int left = Casino_MapTimeLeft();
	int mine = Jackpot_DepositOf(client);
	int coins = 0;
	char text[40];
	if (left <= 1 && left > 0)
	{
		Casino_Reply(client, "Jackpot is no longer available. Please wait for the next map.");
	}
	else if (Jackpot_IsDrawing())
	{
		Casino_Reply(client, "The previous round has ended and the server is currently picking a winner. Please wait for the next round.");
	}
	else if (mine > 0)
	{
		Casino_CoinsText(mine, text, sizeof(text));
		Casino_Reply(client, "You're already in! You entered with %s%s%s. You have a %.2f%% chance of winning the jackpot.", CASINO_BLUE, text, CASINO_WHITE, Jackpot_Chance(mine));
	}
	else if (Jackpot_IsDepositPending(client))
	{
		Casino_Reply(client, "Your deposit is being processed…");
	}
	else if (amount[0] == '\0')
	{
		Stakes_Show(client, Stake_Jackpot);
	}
	else if (!Casino_ParseCoins(amount, coins) || coins < 1 || coins > JACKPOT_MAX_COINS)
	{
		Casino_Reply(client, "Enter the jackpot with 1 to 100,000 Lucky Coins. (eg. !jackpot 25)");
	}
	else if (coins > Casino_LuckyCoins(client))
	{
		Casino_Reply(client, "You do not have that many Lucky Coins. You get more by playing on our servers.");
	}
	else if (Casino_RequireOnline(client))
	{
		sent = Jackpot_Deposit(client, coins, startedAt);
	}
	TitanPerf_Log("jackpot", "cache", startedAt);
	if (sent)
	{
		Stakes_Remember(client, Stake_Jackpot, coins);
		// Instant feedback; the server still takes the Lucky Coins and answers in the result.
		Casino_CoinsText(coins, text, sizeof(text));
		Casino_Reply(client, "Putting %s%s%s into the jackpot…", CASINO_BLUE, text, CASINO_WHITE);
	}
}
