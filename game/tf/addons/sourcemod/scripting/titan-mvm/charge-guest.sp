// titan-mvm: special robots on normal servers (#1589). Now and then an Overclocked, Australium or
// Cursed robot (charge.sp) of any class joins a CTF, CP, KOTH or payload round. titan-legends brings
// its bot and keeps it neutral (guest.sp there): both teams can hurt it, it hunts both and stays out
// of the objective. Name, colours, outline, effects, Cursed traits and robot heads are those of MvM.
//
// It comes more often than a Legend, has much less health and leaves sooner, and never comes while
// a Legend is out or on its way (titan-legends refuses it, and sends it away when a Legend comes).
// Its health grows with the players on RED and BLU, times titan_mvm_guest_x1000 under TF2x1000.
// While the network has an Overcharge Storm (charge-network.sp, #1973) they keep coming, one each
// titan_mvm_guest_storm_wait seconds up to titan_mvm_guest_most at once, and every one here pays 1.5x
// XP. `sm_specialrobot storm` brings a burst of them: a few, one a second, for the same XP.
// Who destroys one gets titan-economy XP (giantKill, half as giantAssist to the assister), capped a
// map. Only with enough players and room on the server, never on the idle server.
//
// charge.sp calls Visitor_Init, Visitor_OnMapStart, Visitor_Tick, Visitor_OnDisconnect and
// Visitor_OnPluginEnd, and asks g_bChargeGuest for what differs from an MvM robot.

#define VISITOR_RETRY 15.0       // it could not come: the next try
#define VISITOR_FREE_SLOTS 2     // player slots a robot leaves free

static ConVar g_cvVisitor;
static ConVar g_cvVisitorInterval;
static ConVar g_cvVisitorHumans;
static ConVar g_cvVisitorMost;
static ConVar g_cvVisitorAustralium;
static ConVar g_cvVisitorCursed;
static ConVar g_cvVisitorSeconds;
static ConVar g_cvVisitorHealth;
static ConVar g_cvVisitorHealthPlayer;
static ConVar g_cvVisitorX1000;
static ConVar g_cvVisitorXp;
static ConVar g_cvVisitorXpCap;
static ConVar g_cvVisitorBurstRobots;
static ConVar g_cvVisitorStormWait;

static bool g_bVisitorBurst[MAXPLAYERS + 1];   // it came in a burst or was here in a Storm: half again the XP
static bool g_bVisitorStaff[MAXPLAYERS + 1];   // staff brought it (sm_specialrobot): no contract progress (#1715)
static float g_fVisitorEnds[MAXPLAYERS + 1];   // it leaves then
static int g_iVisitorPaid[MAXPLAYERS + 1];     // base XP paid for guests this map
static float g_fVisitorLastSeen;               // the last guest was here then, or the map started
static float g_fVisitorNextTry;
static int g_iVisitorPending;                  // robots of a burst still to ask for
static bool g_bVisitorArriving;                // Charge_Apply runs for a guest
static char g_sVisitorRefused[96];             // why the last one could not come (one log line per reason)

void Visitor_Init()
{
	g_cvVisitor = CreateConVar("titan_mvm_guest", "1", "Special robots on normal servers (#1589): an Overclocked, Australium or Cursed robot joins a round now and then, both teams can destroy it (0 off; needs titan_mvm_charge)", _, true, 0.0, true, 1.0);
	g_cvVisitorInterval = CreateConVar("titan_mvm_guest_interval", "360", "Seconds after the last special robot left, or the map started, before the next one joins a normal server (0 only by sm_specialrobot)", _, true, 0.0, true, 7200.0);
	g_cvVisitorHumans = CreateConVar("titan_mvm_guest_min_humans", "4", "Fewest humans on RED and BLU together for a special robot to join a normal server", _, true, 1.0, true, 100.0);
	g_cvVisitorMost = CreateConVar("titan_mvm_guest_most", "4", "Most special robots at once on a normal server, the ones of a burst included", _, true, 1.0, true, 8.0);
	g_cvVisitorAustralium = CreateConVar("titan_mvm_guest_australium", "25", "Percent of the special robots on normal servers that are Australium (the rest is Overclocked)", _, true, 0.0, true, 100.0);
	g_cvVisitorCursed = CreateConVar("titan_mvm_guest_cursed", "10", "Percent of the special robots on normal servers that are Cursed", _, true, 0.0, true, 100.0);
	g_cvVisitorSeconds = CreateConVar("titan_mvm_guest_seconds", "150", "Seconds a special robot stays on a normal server when nobody destroys it", _, true, 30.0, true, 1800.0);
	g_cvVisitorHealth = CreateConVar("titan_mvm_guest_health", "300", "Health of a special robot on a normal server before its tier's factor (2x Overclocked, 4.5x Australium and Cursed)", _, true, 100.0, true, 100000.0);
	g_cvVisitorHealthPlayer = CreateConVar("titan_mvm_guest_health_player", "60", "Health added per human on RED and BLU, before the tier's factor", _, true, 0.0, true, 10000.0);
	g_cvVisitorX1000 = CreateConVar("titan_mvm_guest_x1000", "20", "Health factor of the special robots on a normal server while TF2x1000 is on", _, true, 1.0, true, 200.0);
	g_cvVisitorXp = CreateConVar("titan_mvm_guest_xp", "20", "Base XP for destroying an Overclocked robot on a normal server: Australium 3x, Cursed 6x, half to the assister", _, true, 0.0, true, 500.0);
	g_cvVisitorXpCap = CreateConVar("titan_mvm_guest_xp_cap", "240", "Most base XP one player gets from special robots on a normal server a map (0 no cap)", _, true, 0.0, true, 5000.0);
	g_cvVisitorBurstRobots = CreateConVar("titan_mvm_guest_burst_robots", "3", "Special robots that sm_specialrobot storm brings to a normal server (at most titan_mvm_guest_most)", _, true, 2.0, true, 8.0);
	g_cvVisitorStormWait = CreateConVar("titan_mvm_guest_storm_wait", "20", "Seconds between two special robots on a normal server while the network has an Overcharge Storm, up to titan_mvm_guest_most at once", _, true, 5.0, true, 300.0);
	RegAdminCmd("sm_specialrobot", Command_SpecialRobot, ADMFLAG_GENERIC, "sm_specialrobot <overclocked|australium|cursed|random> [class|@aim|@blue|robot name] [count] [giant]: bring special robots in on MvM maps, or turn living ones, for no XP or drops. off undoes it, menu opens a menu. On a normal server a tier, a class or storm brings guests (owners only).");
}

void Visitor_OnMapStart()
{
	for (int client = 1; client <= MaxClients; client++)
	{
		g_iVisitorPaid[client] = 0;
		g_bVisitorBurst[client] = false;
		g_bVisitorStaff[client] = false;
	}
	g_fVisitorLastSeen = GetGameTime();
	g_fVisitorNextTry = 0.0;
	g_iVisitorPending = 0;
	g_bVisitorArriving = false;
	g_sVisitorRefused[0] = '\0';
}

/** titan-mvm unloads: the robots go too, nothing would make them special any more. */
void Visitor_OnPluginEnd()
{
	Visitor_SendAll("titan-mvm unloaded");
}

void Visitor_OnDisconnect(int client)
{
	g_iVisitorPaid[client] = 0;
	g_bVisitorBurst[client] = false;
	g_bVisitorStaff[client] = false;
}

/** Charge_Apply runs for a guest: Visitor_Announce speaks for it, not Charge_Announce. */
bool Visitor_Arriving()
{
	return g_bVisitorArriving;
}

/** Special robots may come on this map: heads.sp gets its models ready. */
bool Visitor_MapMayHave()
{
	return g_cvVisitor.BoolValue && !Mvm_MapContains("mvm_") && !Visitor_IsIdle();
}

/** The idle server (#1589: never there): titan_idle, or an achievement_ map. */
static bool Visitor_IsIdle()
{
	ConVar idle = FindConVar("titan_idle");
	return (idle != null && idle.IntValue != 0) || Mvm_MapContains("achievement_");
}

/** A human in a team: who may destroy a guest, and whom it hurts. */
bool Visitor_IsPlayer(int client)
{
	return Mvm_IsHuman(client) && GetClientTeam(client) > view_as<int>(TFTeam_Spectator);
}

/** Whom a charged robot's rules hit or pay: a guest anyone in a team, an MvM robot the defenders on RED. */
bool Visitor_IsFoe(bool guest, int client)
{
	return guest ? Visitor_IsPlayer(client) : Mvm_IsHuman(client) && GetClientTeam(client) == view_as<int>(TFTeam_Red);
}

static int Visitor_Humans()
{
	int humans = 0;
	for (int client = 1; client <= MaxClients; client++)
	{
		if (Visitor_IsPlayer(client))
		{
			humans++;
		}
	}
	return humans;
}

// ---- coming ----

/** Every second from charge.sp: robots whose time is up leave, a burst goes on, the next visit is due. */
void Visitor_Tick(float now)
{
	if (GetFeatureStatus(FeatureType_Native, "TitanLegends_AddGuest") != FeatureStatus_Available)
	{
		return;
	}
	if (TitanLegends_GuestCount() > 0)
	{
		g_fVisitorLastSeen = now;
		for (int client = 1; client <= MaxClients; client++)
		{
			if (g_bChargeGuest[client] && now >= g_fVisitorEnds[client])
			{
				Visitor_SendAway(client, "its time was up");
			}
		}
		if (!g_cvVisitor.BoolValue || !g_cvCharge.BoolValue)
		{
			Visitor_SendAll("special robots were switched off");
		}
	}
	if (g_iVisitorPending > 0)
	{
		g_iVisitorPending--;
		if (!Visitor_Bring(Visitor_Tier(true), 0, true, true, true))
		{
			g_iVisitorPending = 0;
		}
		return;
	}
	if (NetStorm_Active())
	{
		Visitor_StormTick(now);
		return;
	}
	if (now < g_fVisitorNextTry || !g_cvVisitor.BoolValue || !g_cvCharge.BoolValue || Mvm_Playing()
		|| !Charge_GuestDue(now - g_fVisitorLastSeen, g_cvVisitorInterval.FloatValue, Visitor_Humans(), g_cvVisitorHumans.IntValue)
		|| Visitor_IsIdle())
	{
		return;
	}
	g_fVisitorNextTry = now + VISITOR_RETRY;
	Visitor_Bring(Visitor_Tier(false), 0, false, true);
}

/** The network has a Storm: the next robot comes a short wait after the last, by the rules of any other visit. */
static void Visitor_StormTick(float now)
{
	for (int client = 1; client <= MaxClients; client++)
	{
		if (g_bChargeGuest[client])
		{
			g_bVisitorBurst[client] = true; // also one that came before the Storm
		}
	}
	// Interval 0: robots only by sm_specialrobot, in a Storm too.
	if (now < g_fVisitorNextTry || !g_cvVisitor.BoolValue || !g_cvCharge.BoolValue || Mvm_Playing()
		|| g_cvVisitorInterval.FloatValue <= 0.0 || Visitor_Humans() < g_cvVisitorHumans.IntValue || Visitor_IsIdle())
	{
		return;
	}
	g_fVisitorNextTry = now + g_cvVisitorStormWait.FloatValue;
	if (TitanLegends_GuestCount() < g_cvVisitorMost.IntValue)
	{
		Visitor_Bring(Visitor_Tier(true), 0, true, true);
	}
}

/** The tier of the next robot; a burst rolls like an Overcharge Storm in MvM. */
static int Visitor_Tier(bool burst)
{
	int roll = GetRandomInt(1, 100);
	return burst ? Charge_ForRoll(roll, true, Trait_On())
		: Charge_GuestTier(roll, g_cvVisitorAustralium.IntValue, g_cvVisitorCursed.IntValue, Trait_On());
}

/** sm_specialrobot storm: the first robot of the burst; the others follow one a second. False when it could not come. */
static bool Visitor_StartBurst()
{
	int robots = g_cvVisitorBurstRobots.IntValue;
	if (robots > g_cvVisitorMost.IntValue)
	{
		robots = g_cvVisitorMost.IntValue;
	}
	if (!Visitor_Bring(Visitor_Tier(true), 0, true, true, true))
	{
		return false;
	}
	g_iVisitorPending = robots - 1;
	EmitSoundToAll(STORM_SOUND);
	PrintCenterTextAll("Overcharge Storm");
	Titan_PrintPlainAll("%sOvercharge Storm%s: special robots are coming. Both teams can destroy them, for 1.5x XP.", TITAN_COLOR_GOLD, TITAN_COLOR_DEFAULT);
	LogMessage("Special robot: an Overcharge Storm of %d robots, %d humans", robots, Visitor_Humans());
	return true;
}

/** Asks titan-legends for a robot; `class` 0 is any. `logIt`: a refusal goes to the log, once per reason. */
static bool Visitor_Bring(int tier, int class, bool burst, bool logIt, bool staff = false)
{
	char reason[96];
	bool coming = false;
	if (TitanLegends_GuestCount() >= g_cvVisitorMost.IntValue)
	{
		FormatEx(reason, sizeof(reason), "%d are here already (titan_mvm_guest_most)", g_cvVisitorMost.IntValue);
	}
	else if (MaxClients - GetClientCount(false) <= VISITOR_FREE_SLOTS)
	{
		strcopy(reason, sizeof(reason), "the server is full");
	}
	else
	{
		coming = TitanLegends_AddGuest(class != 0 ? class : GetRandomInt(1, 9), Charge_GuestTag(tier, burst, staff), reason, sizeof(reason));
	}
	if (coming)
	{
		g_sVisitorRefused[0] = '\0';
		return true;
	}
	if (!logIt || !StrEqual(reason, g_sVisitorRefused))
	{
		LogMessage("Special robot: none came: %s", reason);
	}
	strcopy(g_sVisitorRefused, sizeof(g_sVisitorRefused), reason);
	return false;
}

/** titan-legends: the bot is in, near an objective. It gets its health, tier, look and name. */
public void TitanLegends_OnGuestSpawned(int client, int tag)
{
	bool burst = Charge_GuestTagIsBurst(tag);
	int tier = Charge_GuestTagTier(tag);
	if (!Charge_ValidTier(tier) || !IsClientInGame(client) || !IsPlayerAlive(client))
	{
		return;
	}
	int humans = Visitor_Humans();
	SetEntityHealth(client, Charge_GuestHealth(humans, g_cvVisitorHealth.IntValue, g_cvVisitorHealthPlayer.IntValue, Scale_X1000() ? g_cvVisitorX1000.FloatValue : 1.0));
	g_bVisitorArriving = true;
	Charge_Apply(client, tier);
	g_bVisitorArriving = false;
	g_bChargeGuest[client] = true; // after Charge_Apply, which forgets the last charge first
	g_bVisitorBurst[client] = burst;
	g_bVisitorStaff[client] = Charge_GuestTagIsStaff(tag);
	g_fVisitorEnds[client] = GetGameTime() + g_cvVisitorSeconds.FloatValue;

	char label[32], title[48];
	Charge_ClassName(client, label, sizeof(label));
	Charge_NameText(tier, label, title, sizeof(title));
	SetClientName(client, title);
	Visitor_Announce(client, tier, label);
	LogMessage("Special robot: %s joined%s, %d health, %d humans, stays %d s", title, burst ? " in an Overcharge Storm" : "", g_iChargeMaxHealth[client], humans, g_cvVisitorSeconds.IntValue);
}

/** One line in chat: who came and that both teams may destroy it. */
static void Visitor_Announce(int client, int tier, const char[] label)
{
	if (tier == CHARGE_CHAOS)
	{
		char traits[96];
		Charge_TraitLine(Trait_Traits(client), traits, sizeof(traits));
		Titan_PrintPlainAll("%s%s %s%s is here: %s. Both teams can destroy it for XP.", g_sChargeChat[tier], g_sChargeNames[tier], label, TITAN_COLOR_DEFAULT, traits);
		Trait_ArrivalSound();
		return;
	}
	Titan_PrintPlainAll("%s%s %s%s is here. Both teams can destroy it for XP.", g_sChargeChat[tier], g_sChargeNames[tier], label, TITAN_COLOR_DEFAULT);
}

// ---- leaving ----

void Visitor_SendAway(int client, const char[] why)
{
	if (GetFeatureStatus(FeatureType_Native, "TitanLegends_RemoveGuest") == FeatureStatus_Available)
	{
		TitanLegends_RemoveGuest(client, why);
	}
}

static int Visitor_SendAll(const char[] why)
{
	g_iVisitorPending = 0;
	int sent = 0;
	for (int client = 1; client <= MaxClients; client++)
	{
		if (g_bChargeGuest[client])
		{
			Visitor_SendAway(client, why);
			sent++;
		}
	}
	return sent;
}

/** Event_ChargeDeath, before Charge_Clear: the robot came in a burst. */
bool Visitor_FromBurst(int client)
{
	return g_bVisitorBurst[client];
}

/** Event_ChargeDeath, before Charge_Clear: staff brought the robot, so it counts for no contract (#1715). */
bool Visitor_FromStaff(int client)
{
	return g_bVisitorStaff[client];
}

/** A guest was destroyed: XP to who did it and half to the assister, one line in chat and one in the log. */
void Visitor_Reward(int tier, bool burst, const char[] label, int attacker, int assister)
{
	int xp = Charge_KillXp(g_cvVisitorXp.IntValue, tier, burst);
	if (!Visitor_IsPlayer(attacker))
	{
		LogMessage("Special robot: %s %s destroyed, not by a player", g_sChargeNames[tier], label);
		return;
	}
	int killerXp = Visitor_Pay(attacker, xp, "giantKill");
	int assisterXp = assister != attacker ? Visitor_Pay(assister, xp / 2, "giantAssist") : 0;
	LogMessage("Special robot: %s %s destroyed, %d base XP to the player, %d to the assister", g_sChargeNames[tier], label, killerXp, assisterXp);
	char who[256];
	TitanChat_StyledName(attacker, who, sizeof(who));
	Titan_PrintNamed(0, "\x01%s%s destroyed %s %s%s %s%s", TITAN_COLOR_DEFAULT, who, g_sChargeArticles[tier], g_sChargeChat[tier], g_sChargeNames[tier], label, TITAN_COLOR_DEFAULT);
}

/** Pays at most titan_mvm_guest_xp_cap base XP a map; the XP paid. */
static int Visitor_Pay(int client, int baseXp, const char[] reason)
{
	if (!Visitor_IsPlayer(client) || GetFeatureStatus(FeatureType_Native, "TitanEconomy_AwardXP") != FeatureStatus_Available)
	{
		return 0;
	}
	int pay = Charge_CapXp(baseXp, g_iVisitorPaid[client], g_cvVisitorXpCap.IntValue);
	if (pay > 0)
	{
		g_iVisitorPaid[client] += pay;
		TitanEconomy_AwardXP(client, pay * 1000, reason);
	}
	return pay;
}

// ---- staff ----

/** Special robots may come to this server: a normal one with titan-legends, and not switched off. */
bool Visitor_Allowed()
{
	return GetFeatureStatus(FeatureType_Native, "TitanLegends_AddGuest") == FeatureStatus_Available
		&& g_cvVisitor.BoolValue && g_cvCharge.BoolValue && !Mvm_Playing() && !Visitor_IsIdle();
}

/** On MvM maps special-command.sp answers (#1639). */
public Action Command_SpecialRobot(int client, int args)
{
	if (Mvm_Playing())
	{
		return Special_Command(client, args);
	}
	// A guest pays XP, a robot staff bring in on an MvM map does not: calling one takes the cheats flag, which admins have and mods do not (#1762).
	if (!CheckCommandAccess(client, "sm_specialrobot_guest", ADMFLAG_CHEATS, true))
	{
		Visitor_Reply(client, "Your staff rights cover special robots on MvM maps only.");
		return Plugin_Handled;
	}
	int tier = CHARGE_NONE;
	int class = 0;
	bool burst = false;
	char arg[24];
	for (int index = 1; index <= args; index++)
	{
		GetCmdArg(index, arg, sizeof(arg));
		if (StrEqual(arg, "off", false))
		{
			int sent = Visitor_SendAll("staff sent it away");
			LogAction(client, -1, "\"%L\" sent %d special robots away", client, sent);
			Visitor_Reply(client, sent > 0 ? "The special robots leave." : "No special robot is here.");
			return Plugin_Handled;
		}
		if (StrEqual(arg, "menu", false) && Mvm_IsHuman(client))
		{
			SpecialMenu_Open(client);
			return Plugin_Handled;
		}
		if (StrEqual(arg, "random", false))
		{
			continue;
		}
		if (StrEqual(arg, "storm", false))
		{
			burst = true;
			continue;
		}
		int named = Visitor_TierByName(arg);
		if (named != CHARGE_NONE)
		{
			tier = named;
			continue;
		}
		class = view_as<int>(TF2_GetClass(arg));
		if (class == 0)
		{
			Visitor_Reply(client, "Usage: sm_specialrobot [overclocked, australium, cursed, random, storm, off or menu] [class]");
			return Plugin_Handled;
		}
	}
	if (!Visitor_Allowed())
	{
		Visitor_Reply(client, "Special robots are off here (titan_mvm_guest, normal servers with titan-legends only).");
		return Plugin_Handled;
	}
	bool coming = burst ? Visitor_StartBurst() : Visitor_Bring(tier != CHARGE_NONE ? tier : Visitor_Tier(false), class, false, false, true);
	if (!coming)
	{
		char text[128];
		FormatEx(text, sizeof(text), "No special robot now: %s.", g_sVisitorRefused);
		Visitor_Reply(client, text);
		return Plugin_Handled;
	}
	LogAction(client, -1, "\"%L\" called %s", client, burst ? "a storm of special robots" : "a special robot");
	Visitor_Reply(client, burst ? "Special robots are on their way." : "A special robot is on its way.");
	return Plugin_Handled;
}

/** "australium" is CHARGE_MEGA; CHARGE_NONE when no tier is called that. */
int Visitor_TierByName(const char[] name)
{
	for (int tier = CHARGE_NONE + 1; tier < CHARGE_TIERS; tier++)
	{
		if (StrEqual(name, g_sChargeNames[tier], false))
		{
			return tier;
		}
	}
	return CHARGE_NONE;
}

void Visitor_Reply(int client, const char[] text)
{
	if (client > 0 && IsClientInGame(client))
	{
		Titan_PrintToChat(client, "%s", text);
	}
	else
	{
		ReplyToCommand(client, "%s", text);
	}
}
