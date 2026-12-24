// titan-missions: TF2's own bots help with a team contract (#1960). On PvP a share of each team's bots
// (titan_sidequests_bots) leaves the map objective for the running contract, the rest plays on. So far:
//
// - escort: a team's bots walk with their Civilian and shoot who comes near; the other team's bots hunt it.
//
// A helper keeps TF2's own brain for aiming and shooting, titan/botwalk only picks where it walks (one path search a
// tick for all of them). One living player or bot of a team is always left for the map objective. An Engineer never
// helps, a Medic only guards, a Sniper or Spy only hunts. A bot that is stuck, dead or changed team is let go, and the
// next one is picked within a second. Not on MvM and not on a map without a nav mesh.
// Bots earn nothing, and what they win alone is called off: an active player must have taken part (SideQuestBots_Alone).
// The log has a line for each bot picked (at most SQ_BOTS_LINES a contract) and one at the end.

#define SQ_BOT_JOBS 4         // a team's two: (team - RED) * 2, plus 1 for the hunt
#define SQ_BOTS_LINES 20
#define SQ_BOT_THINK 0.5
#define SQ_BOT_REST 15.0      // a bot that got stuck is not picked again for so long
#define SQ_BOT_GUARD 160.0    // a guard comes this near
#define SQ_BOT_SIGHT 3000.0

enum struct SqBot
{
	int job;           // its job plus 1, 0 = none
	float restUntil;
	float thinkAt;
	bool visible;      // it sees whom it hunts
}

static ConVar s_cvSqBots;
static SqBot s_SqBot[MAXPLAYERS + 1];
static int s_iSqBotGoal[SQ_BOT_JOBS];         // whom the job is about, 0 = no such job now
static float s_flSqBotsAt;                    // helpers are picked again
static int s_iSqBotPicks[SQ_BOT_JOBS];        // for the log
static float s_flSqBotSeconds[SQ_BOT_JOBS];   // walked as a helper
static float s_flSqBotClose[SQ_BOT_JOBS];     // of that by the Civilian (guard) or with it in sight (hunt)

void SideQuestBots_Init()
{
	s_cvSqBots = CreateConVar("titan_sidequests_bots", "0", "PvP: percent of each team's bots that help with the running team contract, the rest plays the map objective (0: none, #1960).", _, true, 0.0, true, 100.0);
	BotWalk_Init();
	LogMessage("Team contracts: bots can help, so far with the escort (#1960, titan_sidequests_bots)");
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
	for (int job = 0; job < SQ_BOT_JOBS; job++)
	{
		s_iSqBotGoal[job] = 0;
		s_iSqBotPicks[job] = 0;
		s_flSqBotSeconds[job] = 0.0;
		s_flSqBotClose[job] = 0.0;
	}
}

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
	if (share > 0 && (QL_IsMvM() || !BotWalk_Ready()))
	{
		share = 0;
	}
	for (int job = 0; job < SQ_BOT_JOBS; job++)
	{
		s_iSqBotGoal[job] = 0;
	}
	if (share > 0)
	{
		SideQuestBots_Jobs();
	}
	for (int client = 1; client <= MaxClients; client++)
	{
		int job = s_SqBot[client].job - 1;
		if (job >= 0 && (s_iSqBotGoal[job] == 0 || !SideQuestBots_May(client, job)))
		{
			s_SqBot[client].job = 0;
		}
	}
	for (int team = SQ_TEAM_RED; team <= SQ_TEAM_BLU; team++)
	{
		SideQuestBots_Fill(team, share, now);
	}
}

/** What there is to do in the running contract. */
static void SideQuestBots_Jobs()
{
	if (g_iSqKind != SQ_KIND_ESCORT)
	{
		return;
	}
	for (int slot = 0; slot < g_iSqNpcCount && slot < 2; slot++)
	{
		if (SideQuestNpc_Standing(slot))
		{
			int team = SideQuestNpc_Team(slot);
			s_iSqBotGoal[(team - SQ_TEAM_RED) * 2] = SideQuestNpc_Get(slot);
			s_iSqBotGoal[(SideQuest_Enemy(team) - SQ_TEAM_RED) * 2 + 1] = SideQuestNpc_Get(slot);
		}
	}
}

/** One of TF2's own bots, no fake client of a plugin and no robot that is neutral or that staff brought. */
static bool SideQuestBots_IsBot(int client)
{
	// No look at the entity's classname: TF2 makes it "player" for its bots too.
	if (!IsClientInGame(client) || !IsFakeClient(client) || IsClientSourceTV(client) || IsClientReplay(client) || g_bSqBot[client])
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
		if (job == first || job == first + 1)
		{
			s_SqBot[client].job = 0;
			helpers[job - first]--;
		}
	}
	bool none[2];
	none[0] = s_iSqBotGoal[first] == 0;
	none[1] = s_iSqBotGoal[first + 1] == 0;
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
	float goal[3], at[3];
	GetClientAbsOrigin(s_iSqBotGoal[job], goal);
	int best;
	float nearest;
	for (int client = 1; client <= MaxClients; client++)
	{
		if (s_SqBot[client].job > 0 || now < s_SqBot[client].restUntil || !SideQuestBots_May(client, job))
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
	s_SqBot[best].job = job + 1;
	s_SqBot[best].thinkAt = 0.0;
	s_SqBot[best].visible = false;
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
		LogMessage("Contract bots: %N (%s, class %d) %s %N, %.0f units away", best, label, TF2_GetPlayerClass(best),
			SideQuestBots_IsHunt(job) ? "hunts" : "guards", s_iSqBotGoal[job], nearest);
	}
	return true;
}

/** OnPlayerRunCmd of everybody but the contract's own fake clients: the walking keys of a helper. */
Action SideQuestBots_RunCmd(int client, int &buttons, float vel[3], float angles[3])
{
	int job = s_SqBot[client].job - 1;
	if (job < 0 || !IsPlayerAlive(client))
	{
		return Plugin_Continue;
	}
	int goal = s_iSqBotGoal[job];
	if (goal == 0 || !IsClientInGame(goal) || !IsPlayerAlive(goal))
	{
		return Plugin_Continue;
	}
	bool hunt = SideQuestBots_IsHunt(job);
	float origin[3], at[3], step[3];
	GetClientAbsOrigin(client, origin);
	GetClientAbsOrigin(goal, at);
	float now = GetGameTime();
	if (now >= s_SqBot[client].thinkAt)
	{
		s_SqBot[client].thinkAt = now + SQ_BOT_THINK;
		s_SqBot[client].visible = hunt && BotAim_Sees(client, goal, SQ_BOT_SIGHT);
		s_flSqBotSeconds[job] += SQ_BOT_THINK;
		if (hunt ? s_SqBot[client].visible : GetVectorDistance(origin, at) <= SQ_ESCORT_FOLLOW)
		{
			s_flSqBotClose[job] += SQ_BOT_THINK;
		}
	}
	bool fight = s_SqBot[client].visible;
	float radius = hunt ? (fight ? BotAim_Range(client) : 40.0) : SQ_BOT_GUARD;
	int how;
	bool walking = BotWalk_Step(client, origin, at, radius, step, how);
	if (fight || walking)
	{
		BotAim_Face(client, fight ? goal : 0, step, buttons, angles);
	}
	bool strafe = (fight || (buttons & IN_ATTACK) != 0) && TF2_GetPlayerClass(client) != TFClass_Sniper;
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
	int guards = s_iSqBotPicks[0] + s_iSqBotPicks[2], hunters = s_iSqBotPicks[1] + s_iSqBotPicks[3];
	for (int client = 1; client <= MaxClients; client++)
	{
		s_SqBot[client].job = 0;
	}
	if (guards + hunters > 0)
	{
		LogMessage("Contract bots: %s is over: %d picked to guard, %.0f s of it, %.0f s near; %d picked to hunt, %.0f s of it, %.0f s with it in sight; %d path searches, %d without a way, %.2f ms each, the slowest %.2f ms",
			g_sSqKindIds[g_iSqKind], guards, s_flSqBotSeconds[0] + s_flSqBotSeconds[2], s_flSqBotClose[0] + s_flSqBotClose[2],
			hunters, s_flSqBotSeconds[1] + s_flSqBotSeconds[3], s_flSqBotClose[1] + s_flSqBotClose[3],
			g_iBotWalkAsks, g_iBotWalkFails, g_iBotWalkAsks > 0 ? g_fBotWalkMs / float(g_iBotWalkAsks) : 0.0, g_fBotWalkWorst);
	}
	SideQuestBots_Clear();
}
