// titan-consumables: the "Be the X" items (#1229). The user turns into a boss
// until they die or the round ends: the boss's model, its health for the number
// of enemies here, its weapons, and one power on the action key
// (playerboss_powers.sp). One table drives all nine: Be the Horsemann, Be the
// Merasmus and Be Legend I to VII. Who a legend is, and its weapons and
// cosmetics, come from titan-legends (playerlook.sp there). The look, the weapons
// and the damage it takes: playerboss_body.sp.
//
// One boss per server at a time. The consume waits for the server's answer
// (Results_WaitsForResult); a refusal before it keeps the item, a refusal after
// it refunds the item. The way back is PlayerBoss_End, called on death, respawn,
// a team or class change, the edges of a round, disconnect, map end and unload.
// A player boss earns nothing for kills and damage: other plugins ask
// Titan_IsPlayerBoss (<titan/playerboss>).

#define PLAYERBOSS_COUNT 9
#define PLAYERBOSS_LEGEND 2       // the row of Legend I
#define PLAYERBOSS_COOLDOWN 300   // seconds from the end of one boss to the next
#define PLAYERBOSS_TICK 0.25
#define PLAYERBOSS_MERASMUS "models/bots/merasmus/merasmus.mdl"

static const char s_sBossFn[PLAYERBOSS_COUNT][] =
{
	"Item_BeHorsemann", "Item_BeMerasmus", "Item_BeLegend1", "Item_BeLegend2", "Item_BeLegend3",
	"Item_BeLegend4", "Item_BeLegend5", "Item_BeLegend6", "Item_BeLegend7"
};

// One row each for the Horsemann, Merasmus and every legend. A legend's name, class, model and power come from titan-legends.
static const char s_sRowName[][] = { "the Horseless Headless Horsemann", "Merasmus", "" };
static const TFClassType s_RowClass[] = { TFClass_DemoMan, TFClass_Soldier, TFClass_Unknown };
static const int s_iRowHealth[] = { 1000, 1200, 1000 };
static const int s_iRowPerEnemy[] = { 400, 450, 400 };
stock const float g_flPBossScale[] = { 1.0, 1.0, 1.35 };
stock const float g_flPBossSpeed[] = { 1.1, 1.3, 1.0 };  // attribute 107, on top of the class's own speed
stock const int g_iPBossMelee[] = { 266, 6, 0 };         // Headtaker, Shovel (not shown); 0 = the legend's weapons

// The one player boss of the server (g_: playerboss_body.sp reads it too).
int g_iPBossUser;     // userid, 0 = none
int g_iPBossClient;
int g_iPBossTeam;
int g_iPBossRow;
int g_iPBossSlot;     // legend slot 1 to 7, 0 = not a legend
int g_iPBossMax;
int g_iPBossHealth;   // the lowest health so far: nothing heals a boss
static int s_iBossSerial;   // a timer of an older boss stops itself
int g_iPBossDress;    // only the newest dress timer applies
static int s_iBossEndedAt;  // GetTime(), 0 = none on this map
TFClassType g_PBossClass;
static TFClassType s_BossOwnClass;
static PlayerBossPower s_BossPower;
char g_sPBossModel[PLATFORM_MAX_PATH];
static char s_sBossName[128];

/* ---------------------------------- item ---------------------------------- */

void PlayerBoss_Init()
{
	HookEvent("player_death", PlayerBoss_OnDeath);
	HookEvent("player_spawn", PlayerBoss_OnSpawn);
	HookEvent("post_inventory_application", PlayerBoss_OnInventory);
	HookEvent("teamplay_round_start", PlayerBoss_OnRoundEdge, EventHookMode_PostNoCopy);
	HookEvent("teamplay_round_win", PlayerBoss_OnRoundEdge, EventHookMode_PostNoCopy);
	HookEventEx("teamplay_round_stalemate", PlayerBoss_OnRoundEdge, EventHookMode_PostNoCopy);
	HookEventEx("arena_win_panel", PlayerBoss_OnRoundEdge, EventHookMode_PostNoCopy);
}

/** Map start (the Horsemann's own model and sounds: Horsemann_Precache). */
void PlayerBoss_Precache()
{
	PrecacheModel(PLAYERBOSS_MERASMUS);
	PlayerBossPower_Precache();
	s_iBossEndedAt = 0;
}

/** Row in the item list, -1 = not one of these items. */
int PlayerBoss_Index(const char[] fn)
{
	if (strncmp(fn, "Item_Be", 7) != 0)
	{
		return -1;
	}
	for (int i = 0; i < PLAYERBOSS_COUNT; i++)
	{
		if (StrEqual(fn, s_sBossFn[i]))
		{
			return i;
		}
	}
	return -1;
}

/** This player is the boss now. */
bool PlayerBoss_IsOn(int client)
{
	return g_iPBossUser != 0 && client == g_iPBossClient && IsClientInGame(client) && GetClientUserId(client) == g_iPBossUser;
}

public any Native_IsPlayerBoss(Handle plugin, int params)
{
	return PlayerBoss_IsOn(GetNativeCell(1));
}

/** Normal servers only: the shared-cheat rules and the rules of the Legend Eggs. Without titan-legends nobody can tell, so no. */
bool PlayerBoss_ModeAllows()
{
	return Gamemode_SharedCheatRules() && !Gamemode_IsJailbreak()
		&& GetFeatureStatus(FeatureType_Native, "TitanLegends_NormalModeHere") == FeatureStatus_Available
		&& TitanLegends_NormalModeHere();
}

/** Refusals that keep the item; false = told why. Also asked again when the consume comes back. */
bool PlayerBoss_CheckUsable(int client, const char[] fn)
{
	int index = PlayerBoss_Index(fn);
	int left = s_iBossEndedAt == 0 ? 0 : s_iBossEndedAt + PLAYERBOSS_COOLDOWN - GetTime();
	char why[160];
	if (!IsPlayerAlive(client))
	{
		strcopy(why, sizeof(why), "You must be alive to use this.");
	}
	else if (GetClientTeam(client) < 2)
	{
		strcopy(why, sizeof(why), "Join a team first.");
	}
	else if (g_iPBossUser != 0)
	{
		FormatEx(why, sizeof(why), "Someone is already %s.", s_sBossName);
	}
	else if (left > 0)
	{
		FormatEx(why, sizeof(why), "The last player boss was here a moment ago. Try again in %d seconds.", left);
	}
	else if (Giant_Resized(client))
	{
		strcopy(why, sizeof(why), "Go back to your normal size first.");
	}
	else if (PlayerBoss_Busy(client))
	{
		strcopy(why, sizeof(why), "Finish what you are doing first (a taunt, a carried building or the Intelligence).");
	}
	else if (!Giant_Fits(client, g_flPBossScale[PlayerBoss_Row(index)]))
	{
		strcopy(why, sizeof(why), "There is no room here. Move to an open space.");
	}
	else if (index >= PLAYERBOSS_LEGEND && !PlayerBoss_LegendAwake(index))
	{
		strcopy(why, sizeof(why), "This Legend cannot fight right now. Try again later.");
	}
	else
	{
		return true;
	}
	Titan_PrintPlain(client, "\x07FF4040%s The item was not consumed.", why);
	Cons_Log(client, fn, "refuse kind=rule reason=playerboss");
	return false;
}

static int PlayerBoss_Row(int index)
{
	return index < PLAYERBOSS_LEGEND ? index : PLAYERBOSS_LEGEND;
}

/** Taunting, in a kart, a ghost, or carrying a building or the Intelligence. */
static bool PlayerBoss_Busy(int client)
{
	return TF2_IsPlayerInCondition(client, TFCond_Taunting) || TF2_IsPlayerInCondition(client, TFCond_HalloweenKart)
		|| TF2_IsPlayerInCondition(client, TFCond_HalloweenGhostMode) || GetEntProp(client, Prop_Send, "m_bCarryingObject") != 0
		|| GetEntPropEnt(client, Prop_Send, "m_hItem") != -1;
}

static bool PlayerBoss_LegendAwake(int index)
{
	char title[128], model[PLATFORM_MAX_PATH];
	int class;
	TitanLegendsPower power;
	return TitanLegends_GetLegend(index - PLAYERBOSS_LEGEND + 1, title, sizeof(title), class, power, model, sizeof(model));
}

/** Applied consume: the user is the boss from now on. False = refund. */
bool PlayerBoss_Apply(int client, const char[] fn)
{
	int index = PlayerBoss_Index(fn);
	if (index == -1 || !PlayerBoss_ModeAllows() || !PlayerBoss_CheckUsable(client, fn))
	{
		return false;
	}
	int row = PlayerBoss_Row(index);
	strcopy(s_sBossName, sizeof(s_sBossName), s_sRowName[row]);
	g_PBossClass = s_RowClass[row];
	s_BossPower = index == 0 ? PlayerBossPower_Boo : PlayerBossPower_FireRing;
	g_iPBossSlot = 0;
	if (row == PLAYERBOSS_LEGEND)
	{
		int class;
		TitanLegendsPower power;
		g_iPBossSlot = index - PLAYERBOSS_LEGEND + 1;
		if (!TitanLegends_GetLegend(g_iPBossSlot, s_sBossName, sizeof(s_sBossName), class, power, g_sPBossModel, sizeof(g_sPBossModel)))
		{
			return false;
		}
		g_PBossClass = view_as<TFClassType>(class);
		s_BossPower = PlayerBossPower_Of(power);
	}
	else
	{
		strcopy(g_sPBossModel, sizeof(g_sPBossModel), index == 0 ? HORSEMANN_MODEL : PLAYERBOSS_MERASMUS);
	}
	PrecacheModel(g_sPBossModel);

	g_iPBossRow = row;
	g_iPBossClient = client;
	g_iPBossUser = GetClientUserId(client);
	g_iPBossTeam = GetClientTeam(client);
	s_BossOwnClass = TF2_GetPlayerClass(client);
	int enemies = Titan_CountPlayers(g_iPBossTeam == 2 ? 3 : 2, false, true);
	g_iPBossMax = s_iRowHealth[row] + enemies * s_iRowPerEnemy[row];
	g_iPBossMax += RoundFloat(float(g_iPBossMax) * World_HealthMultiplierBonus());
	g_iPBossHealth = g_iPBossMax;
	PlayerBossPower_Reset();

	SDKHook(client, SDKHook_GetMaxHealth, PlayerBoss_OnMaxHealth);
	SDKHook(client, SDKHook_OnTakeDamageAlive, PlayerBoss_OnHurt);
	if (s_BossOwnClass != g_PBossClass)
	{
		TF2_SetPlayerClass(client, g_PBossClass, false, false); // for this life: the player's own choice stays
		TF2_RemoveAllWeapons(client);
	}
	TF2_RegeneratePlayer(client); // post_inventory_application also asks for the dress
	SetEntityHealth(client, g_iPBossMax);
	PlayerBoss_SetAttributes(client, true);
	PlayerBoss_KeepLook(client);
	PlayerBoss_DressSoon();
	CreateTimer(PLAYERBOSS_TICK, Timer_PlayerBossTick, ++s_iBossSerial, TIMER_REPEAT | TIMER_FLAG_NO_MAPCHANGE);
	PlayerBoss_Announce(client);
	return true;
}

static void PlayerBoss_Announce(int client)
{
	float pos[3];
	GetClientAbsOrigin(client, pos);
	Cons_Particle(pos, "halloween_boss_summon", 5.0);
	EmitGameSoundToAll("Halloween.HeadlessBossSpawn");
	char name[TITAN_CHAT_NAME_BYTES];
	TitanChat_StyledName(client, name, sizeof(name));
	Titan_PrintPlainAll("%s turned into \x07FF8000%s\x01 with %d health!", name, s_sBossName, g_iPBossMax);
	PrintCenterTextAll("%N turned into %s!", client, s_sBossName);
	char power[32];
	PlayerBossPower_Name(s_BossPower, power, sizeof(power));
	Titan_PrintPlain(client, "You are \x07FF8000%s\x01 until you die or the round ends. Your action key (H) uses \x07FF8000%s\x01. A boss earns nothing for kills and damage.",
		s_sBossName, power);
	LogMessage("Player boss: %L turned into %s (row %d, slot %d) with %d health", client, s_sBossName, g_iPBossRow, g_iPBossSlot, g_iPBossMax);
}

/** TF2's action key uses the boss's power. */
bool PlayerBoss_OnKey(int client, KeyValues kv)
{
	char section[64];
	if (!PlayerBoss_IsOn(client) || !IsPlayerAlive(client) || !kv.GetSectionName(section, sizeof(section))
		|| !StrEqual(section, "+use_action_slot_item_server", false))
	{
		return false;
	}
	PlayerBossPower_Use(client, s_BossPower);
	return true;
}

/* ---------------------------------- run ----------------------------------- */

/** Runs only while there is a boss. */
public Action Timer_PlayerBossTick(Handle timer, int serial)
{
	if (serial != s_iBossSerial || g_iPBossUser == 0)
	{
		return Plugin_Stop;
	}
	int client = g_iPBossClient;
	if (!PlayerBoss_IsOn(client) || !IsPlayerAlive(client) || GetClientTeam(client) != g_iPBossTeam
		|| TF2_GetPlayerClass(client) != g_PBossClass)
	{
		PlayerBoss_End(false);
		return Plugin_Stop;
	}
	int health = GetClientHealth(client);
	if (health > g_iPBossHealth)
	{
		SetEntityHealth(client, g_iPBossHealth);
	}
	else
	{
		g_iPBossHealth = health;
	}
	PlayerBoss_KeepLook(client);
	PlayerBossPower_Tick(client, s_BossPower);
	return Plugin_Continue;
}

/* -------------------------------- way back -------------------------------- */

/** The one way back. `restore`: the player lives on and gets the own class, weapons and health again. */
static void PlayerBoss_End(bool restore)
{
	if (g_iPBossUser == 0)
	{
		return;
	}
	int client = PlayerBoss_IsOn(g_iPBossClient) ? g_iPBossClient : 0;
	g_iPBossUser = 0;
	s_iBossSerial++;
	g_iPBossDress++;
	s_iBossEndedAt = GetTime();
	PlayerBossPower_Reset();
	if (client == 0)
	{
		return;
	}
	SDKUnhook(client, SDKHook_GetMaxHealth, PlayerBoss_OnMaxHealth);
	SDKUnhook(client, SDKHook_OnTakeDamageAlive, PlayerBoss_OnHurt);
	PlayerBoss_SetAttributes(client, false);
	PlayerBossPower_Clear(client);
	int melee = GetPlayerWeaponSlot(client, 2);
	if (g_bAttrib && g_iPBossSlot == 0 && melee > MaxClients)
	{
		TF2Attrib_RemoveByDefIndex(melee, 2); // not in a weapon someone could pick up
		TF2Attrib_RemoveByDefIndex(melee, 264);
	}
	PlayerBoss_SetModel(client, "");
	Giant_SetScale(client, 1.0);
	LogMessage("Player boss: %L is no longer %s", client, s_sBossName);
	if (!restore || !IsPlayerAlive(client))
	{
		return;
	}
	static const int healths[] = { 125, 125, 125, 200, 175, 150, 300, 175, 125, 125 }; // by TFClassType
	if (TF2_GetPlayerClass(client) != s_BossOwnClass)
	{
		TF2_SetPlayerClass(client, s_BossOwnClass, false, false);
	}
	TF2_RemoveAllWeapons(client);
	SetEntityHealth(client, healths[view_as<int>(s_BossOwnClass)]);
	TF2_RegeneratePlayer(client);
	Titan_PrintPlain(client, "You are yourself again.");
}

public void PlayerBoss_OnDeath(Event event, const char[] name, bool dontBroadcast)
{
	int client = GetClientOfUserId(event.GetInt("userid"));
	if (client == 0 || !PlayerBoss_IsOn(client) || (event.GetInt("death_flags") & TF_DEATHFLAG_DEADRINGER))
	{
		return;
	}
	int attacker = GetClientOfUserId(event.GetInt("attacker"));
	PlayerBoss_End(false);
	EmitGameSoundToAll("Halloween.HeadlessBossDeath");
	if (attacker != 0 && attacker != client)
	{
		char killer[TITAN_CHAT_NAME_BYTES];
		TitanChat_StyledName(attacker, killer, sizeof(killer));
		Titan_PrintPlainAll("%s defeated \x07FF8000%s\x01!", killer, s_sBossName);
	}
	else
	{
		Titan_PrintPlainAll("\x07FF8000%s\x01 is defeated!", s_sBossName);
	}
}

public void PlayerBoss_OnSpawn(Event event, const char[] name, bool dontBroadcast)
{
	int client = GetClientOfUserId(event.GetInt("userid"));
	if (client != 0 && PlayerBoss_IsOn(client))
	{
		PlayerBoss_End(false); // a new life: TF2 just gave the class, weapons and health
	}
}

/** A resupply cabinet gave the class's own weapons back. */
public void PlayerBoss_OnInventory(Event event, const char[] name, bool dontBroadcast)
{
	int client = GetClientOfUserId(event.GetInt("userid"));
	if (client != 0 && PlayerBoss_IsOn(client))
	{
		PlayerBoss_DressSoon();
	}
}

public void PlayerBoss_OnRoundEdge(Event event, const char[] name, bool dontBroadcast)
{
	PlayerBoss_End(true);
}

/** Plugin unload. */
void PlayerBoss_RemoveAll()
{
	PlayerBoss_End(true);
}

/** Disconnect: the boss leaves, and an item that still waits for the server's answer is refunded. */
void PlayerBoss_ResetClient(int client)
{
	if (PlayerBoss_IsOn(client))
	{
		PlayerBoss_End(false);
		Titan_PrintPlainAll("\x07FF8000%s\x01 left the server.", s_sBossName);
	}
	if (!IsClientInGame(client) || IsFakeClient(client) || !g_bApi)
	{
		return;
	}
	int userid = GetClientUserId(client);
	StringMapSnapshot keys = g_Pending.Snapshot();
	char eventId[80];
	ConsumePending pending;
	for (int i = 0; i < keys.Length; i++)
	{
		keys.GetKey(i, eventId, sizeof(eventId));
		if (g_Pending.GetArray(eventId, pending, sizeof(pending)) && pending.userid == userid
			&& pending.state == CONSUME_WAIT && PlayerBoss_Index(pending.func) != -1)
		{
			Results_Undelivered(client, eventId, pending.func);
		}
	}
	delete keys;
}

/** Map end: TIMER_FLAG_NO_MAPCHANGE closes the timers. */
void PlayerBoss_OnMapEnd()
{
	PlayerBoss_End(false);
}
