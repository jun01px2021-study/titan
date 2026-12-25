// titan-consumables: the shared gate and clean-up of the Saxton Hale Egg
// (titantf/titan#288, saxton.sp) and the Bot Spawner (#283, botspawner.sp).
// Both bring TFBots with the help of titan-legends' optional natives and wait
// for the server's answer (Results_WaitsForResult).

#define SUMMON_FREE_SLOTS 2 // slots that stay free for players, as with titan-mvm's visiting robots

void Summon_Init()
{
	HookEvent("teamplay_round_win", Summon_OnRoundEdge, EventHookMode_PostNoCopy);
	HookEventEx("teamplay_round_stalemate", Summon_OnRoundEdge, EventHookMode_PostNoCopy);
	HookEventEx("arena_win_panel", Summon_OnRoundEdge, EventHookMode_PostNoCopy);
	HookEvent("teamplay_round_start", Summon_OnRoundEdge, EventHookMode_PostNoCopy); // a restarted round
	HookEventEx("mvm_wave_failed", Summon_OnRoundEdge, EventHookMode_PostNoCopy);
	HookEventEx("mvm_wave_complete", Summon_OnRoundEdge, EventHookMode_PostNoCopy);
	Saxton_Init();
}

bool Summon_Is(const char[] fn)
{
	return StrEqual(fn, SAXTON_FUNCTION) || StrEqual(fn, BOTSPAWNER_FUNCTION);
}

/** The game modes of the Horsemann Egg. In MvM Saxton Hale takes the place of a robot (saxton_mvm.sp). */
bool Summon_ModeAllows(const char[] fn)
{
	return Gamemode_SharedCheatRules() || (StrEqual(fn, SAXTON_FUNCTION) && SaxtonMvm_Here());
}

/** Refusals before the consume: the item is not spent. */
bool Summon_CheckUsable(int client, const char[] fn)
{
	if (!IsPlayerAlive(client))
	{
		Titan_PrintPlain(client, "\x07FF4040You must be alive to use this. The item was not consumed.");
		return false;
	}
	if (GetClientTeam(client) < 2)
	{
		Titan_PrintPlain(client, "\x07FF4040Join a team first. The item was not consumed.");
		return false;
	}
	return StrEqual(fn, SAXTON_FUNCTION) ? Saxton_CheckUsable(client) : BotSpawner_CheckUsable(client);
}

/** Confirmed consume. False = refund. */
bool Summon_Apply(int client, const char[] fn, const char[] eventId)
{
	if (!IsPlayerAlive(client) || GetClientTeam(client) < 2 || !Summon_ModeAllows(fn))
	{
		return false;
	}
	return StrEqual(fn, SAXTON_FUNCTION) ? Saxton_Start(client, eventId) : BotSpawner_Start(client, eventId);
}

bool Summon_HasNative(const char[] nativeName)
{
	return GetFeatureStatus(FeatureType_Native, nativeName) == FeatureStatus_Available;
}

/** Client slots nobody holds, players who are still connecting counted as here. */
int Summon_FreeSlots()
{
	return MaxClients - GetClientCount(false);
}

/** Bots can come now and `bots` of them leave enough slots free; says why not in chat. */
bool Summon_HasRoom(int client, int bots)
{
	char reason[96];
	if (Summon_FreeSlots() < bots + SUMMON_FREE_SLOTS)
	{
		Titan_PrintPlain(client, "\x07FF4040The server is too full for bots right now. The item was not consumed.");
		return false;
	}
	if (!TitanLegends_CanAddGuest(reason, sizeof(reason)))
	{
		Titan_PrintPlain(client, "\x07FF4040Bots cannot come right now: a Legend is here, the round is not running, or this map or mode is not made for bots. The item was not consumed.");
		LogMessage("Summon: %L refused (%s)", client, reason);
		return false;
	}
	return true;
}

/** The item goes back to player `userid` when they are still here. */
void Summon_Refund(int userid, const char[] eventId, const char[] fn, const char[] item, const char[] why)
{
	int client = GetClientOfUserId(userid);
	if (!Cons_IsHuman(client))
	{
		LogMessage("%s: %s; the user left, no refund", item, why);
		return;
	}
	Titan_PrintPlain(client, "\x07FF4040%s: %s.", item, why);
	LogMessage("%s: %L refunded (%s)", item, client, why);
	Results_Undelivered(client, eventId, fn);
}

public void Summon_OnRoundEdge(Event event, const char[] name, bool dontBroadcast)
{
	Saxton_End("the round ended");
	BotSpawner_End("the round ended");
}

public void OnClientPutInServer(int client)
{
	BotSpawner_OnPutInServer(client);
}

void Summon_ResetClient(int client)
{
	Saxton_ResetClient(client);
	BotSpawner_ResetClient(client);
}

void Summon_OnMapEnd()
{
	SaxtonMvm_Forget();
	Saxton_End("the map ended");
	BotSpawner_Shutdown("the map ended");
}

/** Plugin unload. */
void Summon_RemoveAll()
{
	Saxton_End("the plugin was reloaded");
	BotSpawner_Shutdown("the plugin was reloaded");
}
