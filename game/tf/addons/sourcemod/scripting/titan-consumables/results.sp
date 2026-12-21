// titan-consumables: applying consumes. Since #41 the effect of a client-side
// consumable runs when `store.consume` is queued (Results_ApplyNow); its
// result only settles the local count, or gives the unit back on a refusal.
// Server-side consumables still run from TitanAPI_OnEventResult (`applied`, or
// a `duplicate` this plugin was still waiting for). When an effect cannot be
// delivered the plugin emits `store.consume.undelivered` (refunded once by the
// server, within 120 s); it chains after the consume, so the server sees the
// consume first.

/** Every consumable function this plugin can deliver (contract CONSUMABLE_FUNCTIONS). */
bool Results_IsKnownFunction(const char[] fn)
{
	static const char known[][] = {
		"Item_AbyssBreak", "Item_Anomaly", "Item_BasketOfEggs", "Item_BeastSoul", "Item_ChatMegaphone",
		"Item_ContractBooster", "Item_Deflator", "Item_DrTrager", "Item_DudNuke",
		"Item_EncoreTicket", "Item_EntryTicket", "Item_EscapeTicket", "Item_EternalMidnight", "Item_GlowingDust",
		"Item_GoldenKey", "Item_HorsemannEgg", "Item_HotPotato", "Item_InflatableHands", "Item_InflatableHead",
		"Item_InflatableTorso", "Item_JuggernautDisc", "Item_KickYourself", "Item_LegendEgg1", "Item_LegendEgg2",
		"Item_LegendEgg3", "Item_LegendEgg4", "Item_LegendEgg5", "Item_LegendEgg6", "Item_LegendEgg7",
		"Item_MagicCircle", "Item_MapBallot",
		"Item_MedalShower", "Item_MerasmusEgg", "Item_MonoculusEgg", CASHPACK_FUNCTION, TOURTICKET_FUNCTION, "Item_Nuke", "Item_PandorasCamp", "Item_PartyPack",
		"Item_PartyPopper", "Item_Pinata", "Item_PocketRTD", "Item_QuestAlter", "Item_QueueCutter", "Item_Reanimate",
		"Item_Saxxy", "Item_SkeletonHordeEgg", "Item_Slender_SpecialRound", "Item_SpaceWarp", "Item_SSfSS",
		"Item_StackOfChests", "Item_TheDesigner", "Item_ThanosSnap", "Item_WeatherMachine"
	};
	for (int i = 0; i < sizeof(known); i++)
	{
		if (StrEqual(fn, known[i]))
		{
			return true;
		}
	}
	return false;
}

/** Run the in-game effect of consume `eventId`. False = not delivered (refund). */
static bool Results_ApplyEffect(int client, const ConsumePending pending, const char[] eventId)
{
	char fn[48];
	strcopy(fn, sizeof(fn), pending.func);
	if (Results_IsServerSide(fn))
	{
		return true; // server-side: the grants are in the result (never refunded)
	}
	if (StrEqual(fn, CASHPACK_FUNCTION))
	{
		return CashPack_Apply(client); // its own window: MvM setup or a running wave
	}
	if (!Gamemode_IsDodgeball() && !Gamemode_IsRoundActive())
	{
		return false; // the round ended while the consume was in flight
	}
	if (StrEqual(fn, "Item_Reanimate"))
	{
		return Reanimate_Apply(client, pending.target, pending.quality);
	}
	if (Aoe_IndexOf(fn) != -1)
	{
		return Aoe_Apply(client, fn);
	}
	if (StrEqual(fn, "Item_Saxxy"))
	{
		return Player_Saxxy(client);
	}
	if (StrEqual(fn, "Item_GlowingDust"))
	{
		return Player_GlowingDust(client);
	}
	if (StrEqual(fn, "Item_InflatableHead") || StrEqual(fn, "Item_InflatableHands") || StrEqual(fn, "Item_InflatableTorso"))
	{
		return Player_Inflatable(client, fn);
	}
	if (StrEqual(fn, "Item_TheDesigner"))
	{
		return Player_Designer(client);
	}
	if (StrEqual(fn, "Item_SpaceWarp"))
	{
		return Player_SpaceWarp(client);
	}
	if (StrEqual(fn, "Item_Nuke"))
	{
		return World_Nuke(client);
	}
	if (StrEqual(fn, "Item_ThanosSnap"))
	{
		return World_ThanosSnap(client);
	}
	if (StrEqual(fn, "Item_MerasmusEgg"))
	{
		return World_MerasmusEgg(client);
	}
	if (StrEqual(fn, "Item_MonoculusEgg"))
	{
		return World_MonoculusEgg(client);
	}
	if (StrEqual(fn, "Item_SkeletonHordeEgg"))
	{
		return World_SkeletonHordeEgg(client);
	}
	if (StrEqual(fn, "Item_EncoreTicket"))
	{
		return Encore_Apply(client);
	}
	if (StrEqual(fn, "Item_MapBallot"))
	{
		return Ballot_Apply(client, pending.choice);
	}
	if (StrEqual(fn, "Item_HorsemannEgg"))
	{
		return Horsemann_Apply(client, eventId); // refunded later when he never gets to fight
	}
	if (StrEqual(fn, "Item_PartyPopper"))
	{
		return Party_Apply(client);
	}
	if (StrEqual(fn, "Item_Deflator"))
	{
		return Deflator_Apply(client);
	}
	if (StrEqual(fn, "Item_DudNuke"))
	{
		return World_DudNuke(client);
	}
	if (StrEqual(fn, "Item_WeatherMachine"))
	{
		return Weather_Apply(client);
	}
	if (StrEqual(fn, "Item_MedalShower"))
	{
		return Medal_Apply(client);
	}
	if (StrEqual(fn, "Item_Pinata"))
	{
		return Pinata_Apply(client);
	}
	if (StrEqual(fn, "Item_ChatMegaphone"))
	{
		return Megaphone_Apply(client, eventId); // refunded later when no line comes
	}
	if (StrEqual(fn, "Item_HotPotato"))
	{
		return Potato_Apply(client);
	}
	if (LegendEgg_Slot(fn) != 0)
	{
		return LegendEgg_Apply(client, fn, eventId); // refunded later when its neutral legend never comes
	}
	return Bridge_Apply(client, fn);
}

/** Consumables whose grants come from the server: they wait for the result (never refunded). */
bool Results_IsServerSide(const char[] fn)
{
	return StrEqual(fn, "Item_StackOfChests") || StrEqual(fn, "Item_BasketOfEggs") || StrEqual(fn, "Item_QuestAlter")
		|| StrEqual(fn, "Item_GoldenKey") || StrEqual(fn, TOURTICKET_FUNCTION) || Results_IsApiOnly(fn);
}

/** Consumes that wait for the server's result: server-side ones, and the Cash Pack (refundable). */
bool Results_WaitsForResult(const char[] fn)
{
	return Results_IsServerSide(fn) || StrEqual(fn, CASHPACK_FUNCTION);
}

/**
 * Run a client-side consume the moment it is queued (#41). False = it could
 * not be delivered: the refund is queued behind the consume.
 */
bool Results_ApplyNow(int client, const ConsumePending pending, const char[] eventId)
{
	if (!Results_ApplyEffect(client, pending, eventId))
	{
		Results_Undelivered(client, eventId, pending.func);
		return false;
	}
	Results_PrintConsumed(client, pending);
	return true;
}

/** "<player> has consumed: <item>": a Reanimator's to its team only, a Dud Nuke's as a Nuke in the Nuke's colour (dud.sp). */
static void Results_PrintConsumed(int client, const ConsumePending pending)
{
	char name[96], quality[24];
	strcopy(name, sizeof(name), pending.name);
	strcopy(quality, sizeof(quality), pending.quality);
	Dud_PublicItem(pending.func, name, sizeof(name), quality, sizeof(quality));
	Cons_PrintItemMessage(client, "consumed", quality, name, StrEqual(pending.func, "Item_Reanimate") ? GetClientTeam(client) : 0);
}

/**
 * Consumables whose whole effect is on the server (#930 batch 2): the Party
 * Pack's server XP boost and the Contract Booster. The plugin only calls them
 * out; it never refunds them.
 */
static bool Results_IsApiOnly(const char[] fn)
{
	return StrEqual(fn, "Item_PartyPack") || StrEqual(fn, "Item_ContractBooster");
}

/** The chat call-out (and server log line) of an applied API-only consumable. */
static void Results_CallOutApiOnly(int client, const char[] fn)
{
	char name[TITAN_CHAT_NAME_BYTES];
	TitanChat_StyledName(client, name, sizeof(name));
	if (StrEqual(fn, "Item_PartyPack"))
	{
		Titan_PrintPlainAll("%s opened a \x07AC00E6Party Pack\x01: +20%% XP for everyone on this server for 30 minutes!", name);
		LogMessage("Party Pack: %L started +20%% XP for everyone on this server for 30 minutes", client);
	}
	else if (StrEqual(fn, "Item_ContractBooster"))
	{
		Titan_PrintPlainAll("%s used a \x07008EC1Contract Booster\x01: double contract progress for 45 minutes!", name);
		LogMessage("Contract Booster: %L doubled their contract progress for 45 minutes", client);
	}
}

/** Fill a pending record from the result when this plugin lost it (reload). */
static void Results_FromResult(int client, JSONObject result, ConsumePending pending)
{
	pending.userid = GetClientUserId(client);
	pending.slot = result.GetInt("slot");
	pending.target = 0;
	pending.session[0] = '\0';
	pending.choice[0] = '\0'; // a Map Ballot lost its pick: refunded
	JSONObject item = view_as<JSONObject>(result.Get("item"));
	item.GetString("itemRef", pending.itemRef, sizeof(pending.itemRef));
	item.GetString("function", pending.func, sizeof(pending.func));
	item.GetString("name", pending.name, sizeof(pending.name));
	item.GetString("quality", pending.quality, sizeof(pending.quality));
	delete item;
}

void Results_OnConsume(const char[] eventId, const char[] steamId64, TitanEventStatus status,
                       const char[] code, JSONObject result)
{
	if (status == TitanEvent_Retry)
	{
		return; // still queued: the final result follows (#804)
	}
	ConsumePending pending;
	bool known = g_Pending.GetArray(eventId, pending, sizeof(pending));
	g_Pending.Remove(eventId);
	int client = g_bApi ? TitanAPI_FindClientBySteamId64(steamId64) : 0;
	if (client == 0)
	{
		// Gone: its counts were dropped on disconnect, and an effect that could
		// not run had its refund queued with the consume, while it was here.
		return;
	}
	bool applied = status == TitanEvent_Applied || status == TitanEvent_Duplicate;
	if (known)
	{
		TitanPerf_Log("c", "api", pending.queuedAt);
		if (GetClientUserId(client) == pending.userid)
		{
			if (applied)
			{
				Slots_Settle(client, pending.itemRef);
			}
			else
			{
				Slots_AddSpent(client, pending.itemRef, -1); // refused: the unit is back in the count
			}
			if (pending.state == CONSUME_WAIT)
			{
				Slots_ClearWait(client);
			}
		}
		if (pending.state != CONSUME_WAIT)
		{
			// The effect ran when it was queued; nothing more on success.
			if (!applied)
			{
				LogMessage("store.consume of %s by %L refused after its effect ran: %s", pending.func, client, code);
				Results_ShowFailure(client, status, code, pending.name, pending.func);
			}
			return;
		}
	}
	if (status == TitanEvent_Duplicate && !known)
	{
		return; // delivered before a reload
	}
	if (!applied)
	{
		Results_ShowFailure(client, status, code, pending.name, pending.func);
		return;
	}
	if (result == null)
	{
		return;
	}
	if (!known)
	{
		Results_FromResult(client, result, pending);
	}
	bool serverSide = result.GetBool("serverSide");
	char session[80];
	TitanAPI_GetSessionId(client, session, sizeof(session));
	bool sameSession = pending.session[0] == '\0' || StrEqual(session, pending.session);
	bool delivered = sameSession && Results_ApplyEffect(client, pending, eventId);
	if (!delivered && !serverSide)
	{
		Results_Undelivered(client, eventId, pending.func);
		return;
	}
	Results_PrintConsumed(client, pending);
	if (StrEqual(pending.func, "Item_GoldenKey"))
	{
		Titan_PrintToChat(client, "Golden Key ready: your next chest rolls twice and you keep the better item.");
	}
	if (Results_IsApiOnly(pending.func))
	{
		Results_CallOutApiOnly(client, pending.func);
	}
	if (result.GetBool("questAltered"))
	{
		Titan_PrintToChat(client, "Your contract replace timer has been reset.");
		FakeClientCommandEx(client, "sm_quests");
	}
	JSONArray grants = view_as<JSONArray>(result.Get("grants"));
	Results_ShowGrants(client, pending.func, grants);
	delete grants;
	Slots_Load(client);
}

/**
 * Code-specific refusals are game rules; the rest are faults #39 tracks.
 * NOT_OWNED is a fault: the cached count said the player had one (stale cache).
 */
static bool Results_IsRuleCode(const char[] code)
{
	return StrEqual(code, "GOLDEN_KEY_ARMED") || StrEqual(code, "PARTY_PACK_ACTIVE")
		|| StrEqual(code, "CONTRACT_NONE") || StrEqual(code, "CONTRACT_PLAYER_JOB") || StrEqual(code, "CONTRACT_BOOST_ACTIVE") || StrEqual(code, "NOT_MVM");
}

static void Results_ShowFailure(int client, TitanEventStatus status, const char[] code, const char[] name, const char[] fn)
{
	static const char statusNames[][] = { "applied", "duplicate", "rejected", "retry", "expired", "offline", "dropped" };
	char what[96];
	Format(what, sizeof(what), "refuse kind=%s reason=server:%s:%s", Results_IsRuleCode(code) ? "rule" : "fault",
		statusNames[view_as<int>(status)], code[0] != '\0' ? code : "-");
	Cons_Log(client, fn, what);
	if (status == TitanEvent_Expired)
	{
		Titan_PrintToChat(client, "Using the consumable timed out. The item was not consumed.");
	}
	else if (status == TitanEvent_Offline || status == TitanEvent_Dropped)
	{
		Titan_PrintPlain(client, "\x07FF4040The titan.tf service could not be reached, so the item could not be used. The item was not consumed.");
	}
	else if (StrEqual(code, "NOT_OWNED"))
	{
		Titan_PrintPlain(client, "\x07FF4040You do not have any %ss.", name[0] != '\0' ? name : "item");
		TitanAPI_RefreshPlayer(client, "inventory,loadout");
	}
	else if (StrEqual(code, "GOLDEN_KEY_ARMED"))
	{
		Titan_PrintPlain(client, "\x07FF4040You already have a Golden Key waiting for your next chest. The item was not consumed.");
	}
	else if (StrEqual(code, "PARTY_PACK_ACTIVE"))
	{
		Titan_PrintPlain(client, "\x07FF4040A Party Pack is already running on this server. The item was not consumed.");
	}
	else if (StrEqual(code, "CONTRACT_NONE"))
	{
		Titan_PrintPlain(client, "\x07FF4040You have no active contract to boost. The item was not consumed.");
	}
	else if (StrEqual(code, "CONTRACT_PLAYER_JOB"))
	{
		Titan_PrintPlain(client, "\x07FF4040Player-made contracts cannot be boosted. The item was not consumed.");
	}
	else if (StrEqual(code, "CONTRACT_BOOST_ACTIVE"))
	{
		Titan_PrintPlain(client, "\x07FF4040A Contract Booster is already running on your contract. The item was not consumed.");
	}
	else if (StrEqual(code, "NOT_MVM"))
	{
		Titan_PrintPlain(client, "\x07FF4040This item works only on MvM servers. The item was not consumed.");
	}
	else if (StrEqual(code, "DEADLINE") && StrEqual(fn, TOURTICKET_FUNCTION))
	{
		TourTicket_ShowLate(client);
	}
	else
	{
		Titan_PrintPlain(client, "\x07FF4040The titan.tf service refused this item. The item was not consumed. (%s)", code[0] != '\0' ? code : "no reason given");
	}
}

/** The actor's view of server-side grants (one line per received item for the actor). */
static void Results_ShowGrants(int client, const char[] fn, JSONArray grants)
{
	char steamId[24], mine[24], name[96], quality[24];
	TitanAPI_GetSteamId64(client, mine, sizeof(mine));
	int others = 0;
	for (int i = 0; i < grants.Length; i++)
	{
		JSONObject granted = view_as<JSONObject>(grants.Get(i));
		granted.GetString("steamId", steamId, sizeof(steamId));
		granted.GetString("name", name, sizeof(name));
		granted.GetString("quality", quality, sizeof(quality));
		delete granted;
		if (StrEqual(steamId, mine))
		{
			if (StrEqual(fn, TOURTICKET_FUNCTION))
			{
				Format(name, sizeof(name), "%s %s", quality, name); // "Rare Chest"
			}
			Cons_PrintItemMessage(client, StrEqual(fn, "Item_StackOfChests") ? "received from a stack of chests"
				: (StrEqual(fn, TOURTICKET_FUNCTION) ? "received from a Tour Ticket" : "received from an egg basket"), quality, name);
		}
		else
		{
			others++;
		}
	}
	if (others > 0)
	{
		char sharerName[TITAN_CHAT_NAME_BYTES];
		TitanChat_StyledName(client, sharerName, sizeof(sharerName));
		Titan_PrintPlainAll("%s shared a %s with %d other player%s!", sharerName,
			StrEqual(fn, "Item_StackOfChests") ? "Stack of Chests" : "Basket of Eggs", others, others == 1 ? "" : "s");
	}
}

/** `store.gift` notice: a stack of chests / basket of eggs of another player gave us an item. */
void Results_OnGift(int client, JSONObject data)
{
	if (data == null || !data.HasKey("item"))
	{
		return;
	}
	char source[32], name[96], quality[24];
	data.GetString("source", source, sizeof(source));
	JSONObject item = view_as<JSONObject>(data.Get("item"));
	item.GetString("name", name, sizeof(name));
	item.GetString("quality", quality, sizeof(quality));
	delete item;
	char color[8], display[128];
	Cons_RarityColor(quality, color, sizeof(color));
	strcopy(display, sizeof(display), name);
	Titan_RemoveHexColors(display, sizeof(display));
	PrintToChat(client, "\x01You have %s: \x07%s%s",
		StrEqual(source, "Item_StackOfChests") ? "received from a stack of chests" : "received from an egg basket", color, display);
}

/** Ask the server to refund a consume whose effect could not be delivered (also the Chat Megaphone's wait). */
void Results_Undelivered(int client, const char[] consumeEventId, const char[] fn = "")
{
	bool alive = IsPlayerAlive(client);
	JSONObject payload = new JSONObject();
	payload.SetString("consumeEventId", consumeEventId);
	payload.SetString("reason", alive ? "notDelivered" : "dead");
	bool queued = TitanAPI_Emit(client, TITAN_EV_STORE_CONSUME_UNDELIVERED, payload, TITAN_EV_STORE_CONSUME_UNDELIVERED_FLAGS);
	delete payload;
	Cons_Log(client, fn, queued ? (alive ? "undelivered refund=queued alive=1" : "undelivered refund=queued alive=0")
		: "refuse kind=fault reason=refund_not_queued");
	if (queued)
	{
		Titan_PrintToChat(client, "The item could not be used right now. It will be returned to your inventory.");
	}
	else
	{
		Titan_PrintToChat(client, "The item could not be used right now, and its refund could not be queued. Contact staff with the time if it is missing.");
	}
}

void Results_OnRefund(const char[] steamId64, TitanEventStatus status, const char[] code)
{
	if (status == TitanEvent_Retry)
	{
		return; // still queued: the final result follows
	}
	int client = g_bApi ? TitanAPI_FindClientBySteamId64(steamId64) : 0;
	if (client == 0 || status == TitanEvent_Duplicate || StrEqual(code, "ALREADY_REFUNDED"))
	{
		return;
	}
	if (status == TitanEvent_Applied)
	{
		Titan_PrintPlain(client, "Your unused consumable was returned to your inventory.");
		Slots_Load(client);
		return;
	}
	// CONSUME_NOT_FOUND: the consume itself was refused, so nothing was taken (its refusal was shown).
	char what[96];
	Format(what, sizeof(what), "refuse kind=%s reason=refund_refused:%s", StrEqual(code, "CONSUME_NOT_FOUND") ? "rule" : "fault", code[0] != '\0' ? code : "-");
	Cons_Log(client, "", what);
	LogMessage("store.consume.undelivered refused for %N: %s", client, code);
	if (!StrEqual(code, "CONSUME_NOT_FOUND"))
	{
		Titan_PrintPlain(client, "\x07FF4040Your unused item could not be returned automatically (%s). Contact staff with the time and we will return it.", code[0] != '\0' ? code : "no reason given");
	}
}
