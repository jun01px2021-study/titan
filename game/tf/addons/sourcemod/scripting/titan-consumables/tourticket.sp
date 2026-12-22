// titan-consumables: the MvM Tour Ticket (titantf/titan#295). Used during an
// MvM mission it is armed for that player for the mission, with no API call:
// the unit is held back from the slot count. On mvm_mission_complete every
// armed player still on RED has the ticket consumed through `store.consume`,
// and the server grants the bonus in the same transaction (its grants come
// back in the result, results.sp). A mission restart or change, a map change,
// leaving the server or not being on RED at the win drops the ticket: it was
// never spent, so it simply stays in the inventory. One armed ticket per player.
//
// The redeem goes through the durable outbox with no deadline, so a short
// titan.tf outage at the win delays the bonus instead of losing it.

static ConsumePending s_Armed[MAXPLAYERS + 1]; // userid 0 = nothing armed

void TourTicket_Init()
{
	HookEvent("mvm_mission_complete", TourTicket_OnMissionComplete, EventHookMode_PostNoCopy);
	HookEventEx("mvm_reset_stats", TourTicket_OnResetStats, EventHookMode_PostNoCopy);
}

static bool TourTicket_IsArmed(int client)
{
	return s_Armed[client].userid != 0 && s_Armed[client].userid == GetClientUserId(client);
}

/** Refusals before arming: nothing is held back. */
bool TourTicket_CheckUsable(int client)
{
	if (!Gamemode_PlayingMvM())
	{
		Titan_PrintPlain(client, "\x07FF4040The MvM Tour Ticket works only on MvM servers. The item was not consumed.");
		return false;
	}
	if (!Gamemode_MvMMissionOpen())
	{
		Titan_PrintPlain(client, "\x07FF4040Arm the MvM Tour Ticket during a mission, in setup or while a wave runs. The item was not consumed.");
		return false;
	}
	if (GetClientTeam(client) != view_as<int>(TFTeam_Red))
	{
		Titan_PrintPlain(client, "\x07FF4040Join RED to arm the MvM Tour Ticket. The item was not consumed.");
		return false;
	}
	if (TourTicket_IsArmed(client))
	{
		Titan_PrintPlain(client, "\x07FF4040You already have an MvM Tour Ticket armed for this mission. The item was not consumed.");
		return false;
	}
	return true;
}

/** The gate passed (Slots_Use): arm the ticket in `slot` for this mission. */
void TourTicket_Arm(int client, int slot, const char[] itemRef, const char[] name, const char[] quality)
{
	if (!g_bApi)
	{
		Cons_Refuse(client, TOURTICKET_FUNCTION, true, "api_missing", "Items cannot be used on this server right now (its service plugin is not running). The item was not consumed.");
		return;
	}
	ConsumePending armed;
	armed.userid = GetClientUserId(client);
	armed.slot = slot;
	armed.target = 0;
	armed.session[0] = '\0';
	armed.choice[0] = '\0';
	strcopy(armed.itemRef, sizeof(armed.itemRef), itemRef);
	strcopy(armed.func, sizeof(armed.func), TOURTICKET_FUNCTION);
	strcopy(armed.name, sizeof(armed.name), name);
	strcopy(armed.quality, sizeof(armed.quality), quality);
	armed.state = CONSUME_WAIT;
	armed.queuedAt = 0.0;
	s_Armed[client] = armed;
	Slots_AddSpent(client, itemRef, 1); // held back: the slot shows one less until the win or the drop
	char styled[TITAN_CHAT_NAME_BYTES];
	TitanChat_StyledName(client, styled, sizeof(styled));
	Titan_PrintPlainAll("%s armed an \x07FFD700MvM Tour Ticket\x01: a bonus if this mission is won!", styled);
	Titan_PrintToChat(client, "Your ticket is used only if the mission is won while you are on RED. Otherwise it stays in your inventory.");
	char what[64];
	Format(what, sizeof(what), "armed wave=%d", Gamemode_MvMWave());
	Cons_Log(client, TOURTICKET_FUNCTION, what);
	LogMessage("MvM Tour Ticket: %L armed a ticket in wave %d", client, Gamemode_MvMWave());
}

/** Drop an armed ticket (never spent). `tell` = the player is here to read why. */
static void TourTicket_Drop(int client, const char[] reason, bool tell)
{
	if (s_Armed[client].userid == 0)
	{
		return;
	}
	bool same = Cons_IsHuman(client) && TourTicket_IsArmed(client);
	if (same)
	{
		Slots_AddSpent(client, s_Armed[client].itemRef, -1);
	}
	s_Armed[client].userid = 0;
	char what[64];
	Format(what, sizeof(what), "dropped reason=%s", reason);
	Cons_Log(client, TOURTICKET_FUNCTION, what);
	if (same && tell)
	{
		Titan_PrintPlain(client, "Your MvM Tour Ticket was not used (%s). It stays in your inventory.",
			StrEqual(reason, "not_red") ? "you were not on RED when the mission was won" : "the mission was reset");
	}
}

/** The player left: the ticket is kept. */
void TourTicket_ResetClient(int client)
{
	TourTicket_Drop(client, "left", false);
}

/** The map ends before a win: every armed ticket is kept. */
void TourTicket_OnMapEnd()
{
	for (int client = 1; client <= MaxClients; client++)
	{
		TourTicket_Drop(client, "map_change", false);
	}
}

/** mvm_reset_stats: the mission was reset (restarted or changed) before a win. */
public void TourTicket_OnResetStats(Event event, const char[] name, bool dontBroadcast)
{
	for (int client = 1; client <= MaxClients; client++)
	{
		TourTicket_Drop(client, "mission_reset", true);
	}
}

/** mvm_mission_complete: every armed player on RED redeems the ticket. */
public void TourTicket_OnMissionComplete(Event event, const char[] name, bool dontBroadcast)
{
	for (int client = 1; client <= MaxClients; client++)
	{
		if (s_Armed[client].userid == 0)
		{
			continue;
		}
		if (!Cons_IsHuman(client) || !TourTicket_IsArmed(client) || GetClientTeam(client) != view_as<int>(TFTeam_Red))
		{
			TourTicket_Drop(client, "not_red", true);
			continue;
		}
		TourTicket_Redeem(client);
	}
}

/** The server refused the redeem as too old (DEADLINE): titan.tf was out of reach at the win. */
void TourTicket_ShowLate(int client)
{
	Titan_PrintPlain(client, "\x07FF4040titan.tf could not be reached in time when the mission was won, so no Tour Ticket bonus was given. Your ticket stays in your inventory.");
}

/** Consume the armed ticket: the server spends it and grants the bonus. */
static void TourTicket_Redeem(int client)
{
	ConsumePending pending;
	pending = s_Armed[client];
	s_Armed[client].userid = 0;
	JSONObject payload = new JSONObject();
	payload.SetString("itemRef", pending.itemRef);
	payload.SetInt("slot", pending.slot);
	char eventId[80];
	bool queued = g_bApi && TitanAPI_EmitEx(client, TITAN_EV_STORE_CONSUME, payload, TitanEmit_NoDeadline, eventId, sizeof(eventId));
	delete payload;
	if (!queued)
	{
		Slots_AddSpent(client, pending.itemRef, -1);
		Cons_Refuse(client, TOURTICKET_FUNCTION, true, "queue_failed", "Your MvM Tour Ticket bonus could not be sent to titan.tf (the server's event queue is full or offline). The ticket was not consumed.");
		return;
	}
	TitanAPI_RequestFlush();
	// The held-back unit is now the queued spend: the count stays one lower
	// and results.sp settles it (or gives it back on a refusal).
	TitanAPI_GetSessionId(client, pending.session, sizeof(pending.session));
	pending.state = CONSUME_WAIT;
	pending.queuedAt = GetEngineTime();
	g_Pending.SetArray(eventId, pending, sizeof(pending));
	Cons_Log(client, TOURTICKET_FUNCTION, "redeem queued path=outbox");
	LogMessage("MvM Tour Ticket: %L won the mission, the ticket is redeemed (%s)", client, eventId);
}
