// titan-missions: TF2's own bots help with a team contract (#1960). On PvP a share of each team's bots
// (titan_sidequests_bots) leaves the map objective for the running contract, the rest plays on. What they do in each
// kind is in sidequest-bot-jobs.sp; this file picks them and walks them. titan_sidequests_bots_kinds has the kinds that
// are on: one goes in when its run on a test server passed (game/tests/contract-bots.sh).
//
// A helper keeps TF2's own brain for aiming and shooting at players, titan/botwalk only picks where it walks (one path
// search a tick for all of them). One living player or bot of a team is always left for the map objective. An Engineer
// never helps, a Medic only helps its own side, a Sniper or Spy only goes against the other. A bot that is stuck, dead or
// changed team is let go, and the next one is picked within a second. Not on MvM and not on a map without a nav mesh.
// Bots earn nothing, and what they win alone is called off: an active player must have taken part (SideQuestBots_Alone).
// The log has a line at the start, one for each bot picked (at most SQ_BOTS_LINES a contract) and one at the end.

#define SQ_BOTS_LINES 20
#define SQ_BOT_THINK 0.5
#define SQ_BOT_REST 15.0      // a bot that got stuck is not picked again for so long
#define SQ_BOT_SIGHT 3000.0

enum struct SqBot
{
	int job;           // its job plus 1, 0 = none
	float restUntil;
	float thinkAt;
	bool goes;         // it has somewhere to go, the fields below
	float at[3];
	float reach;
	int who;           // the player it hunts
	int prop;          // what it shoots, an entity reference
	bool visible;      // it sees `who` or `prop`
}

static ConVar s_cvSqBots;
static ConVar s_cvSqBotKinds;
static SqBot s_SqBot[MAXPLAYERS + 1];
static float s_flSqBotsAt;                    // helpers are picked again
static bool s_bSqBotsSaid;                    // the log has this contract's first line
static int s_iSqBotPicks[SQ_BOT_JOBS];        // for the log
static float s_flSqBotSeconds[SQ_BOT_JOBS];   // walked as a helper
static float s_flSqBotClose[SQ_BOT_JOBS];     // of that where it had to be, or with its target in sight

void SideQuestBots_Init()
{
	s_cvSqBots = CreateConVar("titan_sidequests_bots", "50", "PvP: percent of each team's bots that help with the running team contract, the rest plays the map objective (0: none, #1960).", _, true, 0.0, true, 100.0);
	s_cvSqBotKinds = CreateConVar("titan_sidequests_bots_kinds", "escort,protect,defend,destroy,capture,extract,line,crits,medic,hotzone,crate,wanted,king,wager,pumpkin,goldrush,ducks,heist,cart,defuse,supply,laststand,fort,target", "PvP: the team contracts that bots help with, ids with commas between them, or all (#1960).");
	BotWalk_Init();
	LogMessage("Team contracts: bots can help (#1960, titan_sidequests_bots, titan_sidequests_bots_kinds)");
}

void SideQuestBots_OnMapStart()
{
	BotWalk_OnMapStart();
	for (int client = 0; client <= MAXPLAYERS; client++)
	{
		s_SqBot[client].job = 0;
		s_SqBot[client].restUntil = 0.0;
	}
	SideQuestBots_Clear();
}

void SideQuestBots_OnPluginEnd()
{
	BotWalk_Cleanup();
}

void SideQuestBots_OnClientDisconnect(int client)
{
	s_SqBot[client].job = 0;
	s_SqBot[client].restUntil = 0.0;
}

static void SideQuestBots_Clear()
{
	s_flSqBotsAt = 0.0;
	s_bSqBotsSaid = false;
	SideQuestBots_NoJobs();
	for (int job = 0; job < SQ_BOT_JOBS; job++)
	{
		s_iSqBotPicks[job] = 0;
		s_flSqBotSeconds[job] = 0.0;
		s_flSqBotClose[job] = 0.0;
	}
}

/** Bots help with this kind (titan_sidequests_bots_kinds). */
static bool SideQuestBots_KindOn(int kind)
{
	char kinds[256], id[24];
	s_cvSqBotKinds.GetString(kinds, sizeof(kinds));
	ReplaceString(kinds, sizeof(kinds), " ", "");
	Format(kinds, sizeof(kinds), ",%s,", kinds);
	FormatEx(id, sizeof(id), ",%s,", g_sSqKindIds[kind]);
	return StrEqual(kinds, ",all,", false) || StrContains(kinds, id, false) != -1;
}

/** Against the other team: hunt or attack. */
static bool SideQuestBots_IsHunt(int job)
{
	return (job & 1) != 0;
}

static int SideQuestBots_Team(int job)
{
	return SQ_TEAM_RED + job / 2;
}

/** While a contract runs: who helps, looked at once a second. */
void SideQuestBots_Tick()
{
	float now = GetGameTime();
	if (now < s_flSqBotsAt)
	{
		return;
	}
	s_flSqBotsAt = now + 1.0;
	int share = s_cvSqBots.IntValue;
	if (share > 0 && (QL_IsMvM() || !SideQuestBots_KindOn(g_iSqKind) || !BotWalk_Ready()))
	{
		share = 0;
	}
	if (!s_bSqBotsSaid && s_cvSqBots.IntValue > 0 && !QL_IsMvM() && SideQuestBots_KindOn(g_iSqKind))
	{
		s_bSqBotsSaid = true;
		SideQuestBots_Say(share);
	}
	SideQuestBots_NoJobs();
	if (share > 0)
	{
		SideQuestBots_FindJobs();
	}
	for (int client = 1; client <= MaxClients; client++)
	{
		int job = s_SqBot[client].job - 1;
		if (job >= 0 && (g_SqBotJob[job].type == SqBotJob_None || !SideQuestBots_May(client, job)))
		{
			s_SqBot[client].job = 0;
		}
	}
	if (g_iSqBotCarrier != 0 && s_SqBot[g_iSqBotCarrier].job == 0 && SideQuestBots_IsBot(g_iSqBotCarrier))
	{
		SideQuestBots_Take(g_iSqBotCarrier, SideQuestBots_Job(GetClientTeam(g_iSqBotCarrier), false), 0.0); // it brings it home
	}
	for (int team = SQ_TEAM_RED; team <= SQ_TEAM_BLU; team++)
	{
		SideQuestBots_Fill(team, share, now);
	}
}

/** The log's first line of a contract: whether bots can help here, and how many there are. */
static void SideQuestBots_Say(int share)
{
	int bots[2];
	for (int client = 1; client <= MaxClients; client++)
	{
		if (SideQuestBots_IsBot(client) && GetClientTeam(client) >= SQ_TEAM_RED)
		{
			bots[GetClientTeam(client) - SQ_TEAM_RED]++;
		}
	}
	LogMessage("Contract bots: %s begins, %d percent of the bots may help, RED has %d and BLU %d%s", g_sSqKindIds[g_iSqKind], share, bots[0], bots[1],
		share > 0 ? "" : ", as this map has no nav mesh");
}

/** One of TF2's own bots, no fake client of a plugin and no robot that is neutral or that staff brought. */
bool SideQuestBots_IsBot(int client)
{
	// No look at the entity's classname: TF2 makes it "player" for its bots too.
	if (!IsClientInGame(client) || !IsFakeClient(client) || IsClientSourceTV(client) || IsClientReplay(client) || QL_IsHuman(client) || g_bSqBot[client])
	{
		return false;
	}
	return !Titan_IsForcedRobot(client)
		&& (GetFeatureStatus(FeatureType_Native, "TitanLegends_IsNeutral") != FeatureStatus_Available || !TitanLegends_IsNeutral(client));
}

/** This bot can do that job now. */
static bool SideQuestBots_May(int client, int job)
{
	if (!SideQuestBots_IsBot(client) || !SideQuest_IsLiving(client, SideQuestBots_Team(job)) || GetEntPropEnt(client, Prop_Send, "m_hItem") > 0)
	{
		return false; // who has the flag brings it home
	}
	if (client == g_iSqBotCarrier)
	{
		return !SideQuestBots_IsHunt(job);
	}
	switch (TF2_GetPlayerClass(client))
	{
		case TFClass_Engineer: return false;
		case TFClass_Medic: return !SideQuestBots_IsHunt(job);
		case TFClass_Sniper, TFClass_Spy: return SideQuestBots_IsHunt(job);
	}
	return true;
}

/** Brings `team` to its share of helpers, the job with fewer of them first. */
static void SideQuestBots_Fill(int team, int share, float now)
{
	int bots, living, helpers[2];
	int first = (team - SQ_TEAM_RED) * 2;
	for (int client = 1; client <= MaxClients; client++)
	{
		if (!IsClientInGame(client) || GetClientTeam(client) != team || g_bSqBot[client])
		{
			continue;
		}
		bots += SideQuestBots_IsBot(client) ? 1 : 0;
		living += IsPlayerAlive(client) ? 1 : 0;
		if (s_SqBot[client].job > 0)
		{
			helpers[s_SqBot[client].job - 1 - first]++;
		}
	}
	int most = RoundToCeil(float(bots * share) / 100.0);
	most = most > living - 1 ? living - 1 : most; // somebody plays the map
	for (int client = 1; client <= MaxClients && helpers[0] + helpers[1] > most; client++)
	{
		int job = s_SqBot[client].job - 1;
		if ((job == first || job == first + 1) && client != g_iSqBotCarrier)
		{
			s_SqBot[client].job = 0;
			helpers[job - first]--;
		}
	}
	bool none[2];
	none[0] = g_SqBotJob[first].type == SqBotJob_None;
	none[1] = g_SqBotJob[first + 1].type == SqBotJob_None;
	while (helpers[0] + helpers[1] < most && !(none[0] && none[1]))
	{
		int kind = none[0] || (!none[1] && helpers[1] < helpers[0]) ? 1 : 0;
		if (SideQuestBots_Pick(first + kind, now))
		{
			helpers[kind]++;
		}
		else
		{
			none[kind] = true;
		}
	}
}

/** The nearest bot that can takes the job. False when there is none. */
static bool SideQuestBots_Pick(int job, float now)
{
	float goal[3], at[3], reach, nearest;
	int best, who, prop;
	for (int client = 1; client <= MaxClients; client++)
	{
		if (s_SqBot[client].job > 0 || now < s_SqBot[client].restUntil || !SideQuestBots_May(client, job)
			|| !SideQuestBots_Where(client, job, goal, reach, who, prop))
		{
			continue;
		}
		GetClientAbsOrigin(client, at);
		float distance = GetVectorDistance(at, goal);
		if (best == 0 || distance < nearest)
		{
			best = client;
			nearest = distance;
		}
	}
	if (best == 0)
	{
		return false;
	}
	SideQuestBots_Take(best, job, nearest);
	return true;
}

static void SideQuestBots_Take(int best, int job, float nearest)
{
	s_SqBot[best].job = job + 1;
	s_SqBot[best].thinkAt = 0.0;
	s_SqBot[best].goes = false;
	BotWalk_Reset(best);
	int picks;
	for (int i = 0; i < SQ_BOT_JOBS; i++)
	{
		picks += s_iSqBotPicks[i];
	}
	if (picks == 0)
	{
		BotWalk_ResetCost();
	}
	s_iSqBotPicks[job]++;
	if (picks < SQ_BOTS_LINES)
	{
		char label[8];
		SideQuest_TeamLabel(SideQuestBots_Team(job), label, sizeof(label));
		char whom[MAX_NAME_LENGTH + 1];
		if (g_SqBotJob[job].type == SqBotJob_Player && g_SqBotJob[job].who != best)
		{
			FormatEx(whom, sizeof(whom), " %N", g_SqBotJob[job].who);
		}
		LogMessage("Contract bots: %N (%s, class %d) %s%s, %.0f units away", best, label, TF2_GetPlayerClass(best),
			best == g_iSqBotCarrier ? "brings the case home" : g_SqBotJob[job].word, whom, nearest);
	}
}

/** Twice a second: where the helper goes now, and whether it sees what it is after. */
static void SideQuestBots_Think(int client, int job, const float origin[3])
{
	int who, prop;
	float at[3], reach;
	s_SqBot[client].goes = SideQuestBots_Where(client, job, at, reach, who, prop);
	s_SqBot[client].visible = false;
	if (!s_SqBot[client].goes)
	{
		return;
	}
	s_SqBot[client].at = at;
	s_SqBot[client].reach = reach;
	s_SqBot[client].who = who;
	s_SqBot[client].prop = prop != 0 ? EntIndexToEntRef(prop) : INVALID_ENT_REFERENCE;
	if (who != 0)
	{
		s_SqBot[client].visible = BotAim_Sees(client, who, SQ_BOT_SIGHT);
	}
	else if (prop != 0)
	{
		s_SqBot[client].visible = BotAim_SeesProp(client, prop, SQ_BOT_SIGHT);
	}
	s_flSqBotSeconds[job] += SQ_BOT_THINK;
	float near = reach + 50.0;
	near = near > 200.0 ? near : 200.0;
	if (s_SqBot[client].visible || GetVectorDistance(origin, at) <= near)
	{
		s_flSqBotClose[job] += SQ_BOT_THINK;
	}
}

/** OnPlayerRunCmd of everybody but the contract's own fake clients: the walking keys of a helper. */
Action SideQuestBots_RunCmd(int client, int &buttons, float vel[3], float angles[3])
{
	int job = s_SqBot[client].job - 1;
	if (job < 0 || !IsPlayerAlive(client))
	{
		return Plugin_Continue;
	}
	float origin[3], at[3], step[3];
	GetClientAbsOrigin(client, origin);
	float now = GetGameTime();
	if (now >= s_SqBot[client].thinkAt)
	{
		s_SqBot[client].thinkAt = now + SQ_BOT_THINK;
		SideQuestBots_Think(client, job, origin);
	}
	int who = s_SqBot[client].who;
	if (!s_SqBot[client].goes || (who != 0 && (!IsClientInGame(who) || !IsPlayerAlive(who))))
	{
		return Plugin_Continue;
	}
	at = s_SqBot[client].at;
	if (who != 0)
	{
		GetClientAbsOrigin(who, at);
	}
	else if (g_SqBotJob[job].type == SqBotJob_Player && client != g_iSqBotCarrier && IsClientInGame(g_SqBotJob[job].who))
	{
		GetClientAbsOrigin(g_SqBotJob[job].who, at); // whom it guards walks on
	}
	bool fight = s_SqBot[client].visible;
	int how, prop = who == 0 && fight ? EntRefToEntIndex(s_SqBot[client].prop) : INVALID_ENT_REFERENCE;
	bool walking = BotWalk_Step(client, origin, at, fight ? BotAim_Range(client) : s_SqBot[client].reach, step, how);
	if (prop != INVALID_ENT_REFERENCE)
	{
		BotAim_ShootProp(client, prop, buttons, angles);
	}
	else if (walking || (fight && who != 0))
	{
		BotAim_Face(client, fight ? who : 0, step, buttons, angles);
	}
	bool strafe = ((fight && who != 0) || (buttons & IN_ATTACK) != 0) && prop == INVALID_ENT_REFERENCE && TF2_GetPlayerClass(client) != TFClass_Sniper;
	if (!BotWalk_Move(client, origin, walking, step, how, strafe, angles[1], buttons, vel))
	{
		s_SqBot[client].job = 0; // it is stuck: its own brain has it back, another bot takes over
		s_SqBot[client].restUntil = now + SQ_BOT_REST;
	}
	return Plugin_Changed;
}

/** Bots help on this server, and nobody who plays took part in what `g_iSqTeam` just won. */
bool SideQuestBots_Alone()
{
	if (s_cvSqBots.IntValue <= 0 || QL_IsMvM())
	{
		return false;
	}
	for (int client = 1; client <= MaxClients; client++)
	{
		if (g_bSqContributor[client] && SideQuestRole_Rank(client) != SQ_ROLE_NEVER
			&& (GetClientTeam(client) == g_iSqTeam || (g_bSqCoop && GetClientTeam(client) >= SQ_TEAM_RED)))
		{
			return false;
		}
	}
	return true;
}

/** The contract is over: the helpers go back to the map, and the log says what they did. */
void SideQuestBots_End()
{
	int own = s_iSqBotPicks[0] + s_iSqBotPicks[2], against = s_iSqBotPicks[1] + s_iSqBotPicks[3];
	for (int client = 1; client <= MaxClients; client++)
	{
		s_SqBot[client].job = 0;
	}
	if (own + against > 0)
	{
		LogMessage("Contract bots: %s is over: %d picked for their own side, %.0f s of it, %.0f s there; %d picked against the other, %.0f s of it, %.0f s there or with it in sight; %d path searches, %d without a way, %.2f ms each, the slowest %.2f ms",
			g_sSqKindIds[g_iSqKind], own, s_flSqBotSeconds[0] + s_flSqBotSeconds[2], s_flSqBotClose[0] + s_flSqBotClose[2],
			against, s_flSqBotSeconds[1] + s_flSqBotSeconds[3], s_flSqBotClose[1] + s_flSqBotClose[3],
			g_iBotWalkAsks, g_iBotWalkFails, g_iBotWalkAsks > 0 ? g_fBotWalkMs / float(g_iBotWalkAsks) : 0.0, g_fBotWalkWorst);
	}
	SideQuestBots_Clear();
}
