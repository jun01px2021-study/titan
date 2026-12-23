// titan-consumables: items in a Slender Fortress round (#1731). An item works
// while the round runs; every refusal says the real reason and spends nothing.
// The Entry Ticket is for a player who waits (also dead, or as a ghost), the
// Escape Ticket for one who is still in the round.

#define SLENDER_ENTRY "Item_EntryTicket"
#define SLENDER_ESCAPE "Item_EscapeTicket"

/** Seconds after the Entry Ticket until the player must be in the round (a ghost is respawned first). */
#define SLENDER_ENTRY_CHECK 1.0

/** Refuses an item while no Slender round runs. False when this is not a Slender map. */
bool Slender_RefuseRound(int client, const char[] fn)
{
	if (!Gamemode_IsSF2())
	{
		return false;
	}
	TitanSlenderRound state = TitanSlender_Round();
	char name[16], reason[32];
	TitanSlender_RoundName(state, name, sizeof(name));
	FormatEx(reason, sizeof(reason), "slender_round_%s", name);
	switch (state)
	{
		case TitanSlender_Waiting:
			Cons_Refuse(client, fn, false, reason, "The Slender round has not started: the server waits for players. The item was not consumed.");
		case TitanSlender_Intro:
			Cons_Refuse(client, fn, false, reason, "The Slender round is just starting. Try again in a few seconds. The item was not consumed.");
		case TitanSlender_Outro:
			Cons_Refuse(client, fn, false, reason, "This Slender round is over. Try again when the next one runs. The item was not consumed.");
		default:
			Cons_Refuse(client, fn, false, reason, "No Slender round is running. The item was not consumed.");
	}
	return true;
}

/** May a dead player pick this item in the !c panel? */
bool Slender_WorksDead(const char[] fn)
{
	return StrEqual(fn, SLENDER_ENTRY) && Gamemode_IsSF2();
}

/** The tickets' own rules; the round itself is checked before. */
bool Slender_CheckTicket(int client, const char[] fn)
{
	if (!Gamemode_IsSF2())
	{
		return true;
	}
	bool escaped = SF2_DidClientEscape(client);
	if (SF2_IsClientProxy(client))
	{
		Cons_Refuse(client, fn, false, "slender_proxy", "You play for the boss right now. Try again once you wait for the next round. The item was not consumed.");
		return false;
	}
	if (StrEqual(fn, SLENDER_ENTRY))
	{
		if (!SF2_IsClientEliminated(client))
		{
			Cons_Refuse(client, fn, false, escaped ? "slender_escaped" : "slender_in_round",
				escaped ? "You already escaped this round. The item was not consumed." : "You are already in this round. The item was not consumed.");
			return false;
		}
		if (GetClientTeam(client) < 2)
		{
			Cons_Refuse(client, fn, false, "slender_no_team", "Join a team first, then use the Entry Ticket. The item was not consumed.");
			return false;
		}
		return true;
	}
	if (escaped)
	{
		Cons_Refuse(client, fn, false, "slender_escaped", "You already escaped this round. The item was not consumed.");
		return false;
	}
	if (!IsPlayerAlive(client) || !TitanSlender_InRound(client))
	{
		Cons_Refuse(client, fn, false, "slender_not_in_round", "Only a player in the round can escape. The item was not consumed.");
		return false;
	}
	return true;
}

/** After the mode took a ticket: look whether it worked, else give the item back. */
void Slender_WatchTicket(int client, const char[] fn, const char[] eventId)
{
	if (!StrEqual(fn, SLENDER_ENTRY) && !StrEqual(fn, SLENDER_ESCAPE))
	{
		return;
	}
	DataPack pack;
	CreateDataTimer(SLENDER_ENTRY_CHECK, Slender_CheckDone, pack, TIMER_FLAG_NO_MAPCHANGE);
	pack.WriteCell(GetClientUserId(client));
	pack.WriteString(fn);
	pack.WriteString(eventId);
}

static Action Slender_CheckDone(Handle timer, DataPack pack)
{
	pack.Reset();
	int client = GetClientOfUserId(pack.ReadCell());
	if (client == 0 || !IsClientInGame(client) || !TitanSlender_IsRunning())
	{
		return Plugin_Stop;
	}
	char fn[48], eventId[80], round[16], what[64];
	pack.ReadString(fn, sizeof(fn));
	pack.ReadString(eventId, sizeof(eventId));
	bool entry = StrEqual(fn, SLENDER_ENTRY);
	TitanSlenderRound state = TitanSlender_Round();
	TitanSlender_RoundName(state, round, sizeof(round));
	bool worked = entry ? !SF2_IsClientEliminated(client) : SF2_DidClientEscape(client);
	FormatEx(what, sizeof(what), "%s round=%s", worked ? "slender_done" : "slender_failed", round);
	Cons_Log(client, fn, what);
	if (worked)
	{
		LogMessage("%s accepted: the player %s (round state %s).", entry ? "Entry Ticket" : "Escape Ticket",
			entry ? "is now in the running round" : "escaped", round);
	}
	else if (TitanSlender_RoundRuns(state))
	{
		LogError("%s did nothing in a running round (state %s); the item goes back.", fn, round);
		Results_Undelivered(client, eventId, fn);
	}
	return Plugin_Stop;
}
