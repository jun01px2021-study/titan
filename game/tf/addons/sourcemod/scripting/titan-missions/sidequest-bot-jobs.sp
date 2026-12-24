// titan-missions: what the bots of each team do in the running contract (#1960); sidequest-bots.sp picks and walks them.
// A team has two jobs: the even one is for its own side (guard, hold, fetch, push), the odd one against the other team.
//
//   escort, protect, king, target, wanted, laststand   guard their own, hunt the other team's
//   hotzone, crate, capture, defuse                    hold the zone
//   extract     guard the way out from beside it: a bot inside would hold up the other team's players
//   defend      hold their spot, attack the other team's
//   cart        push it
//   heist       fetch the case and bring it home, guard who carries it, hunt the other team's carrier
//   supply      the same, but only players may pick that one up
//   goldrush, ducks   walk to the nearest one
//   medic       stand at their Medic, attack who stands at the other one
//   line        walk over it once a life, then hold it
//   fort        stay by theirs, shoot the other one
//   pumpkin     shoot the nearest pumpkin
//   destroy, crits, wager   hunt the nearest enemy (destroy: of the class that counts)
//
// The quiz and the quick kinds are a player's own task, and the rest is MvM only: no bot takes part.

enum
{
	SqBotJob_None,
	SqBotJob_Player,  // `who`: guard (even) or hunt (odd)
	SqBotJob_Place,   // stand within `reach` of `at`
	SqBotJob_Enemy,   // the nearest enemy, of `class` when it is set
	SqBotJob_Pickup,  // the nearest bar or duck
	SqBotJob_Pumpkin,
	SqBotJob_Line,
	SqBotJob_Fort,    // shoot `prop`
}

enum struct SqBotJob
{
	int type;
	int who;
	int class;
	int prop;      // entity reference
	float at[3];
	float reach;
	char word[32]; // for the log: "guards", "holds the zone"
}

#define SQ_BOT_JOBS 4          // a team's two: (team - RED) * 2, plus 1 against the other team
#define SQ_BOT_GUARD 160.0     // a guard comes this near
#define SQ_BOT_HOLD 150.0      // well inside a zone (SQ_ZONE_RADIUS)
#define SQ_BOT_OUTSIDE 420.0   // beside a zone, not in it
#define SQ_BOT_OVER 250.0      // so far over the line

SqBotJob g_SqBotJob[SQ_BOT_JOBS];
int g_iSqBotCarrier;           // the bot that carries the case home, 0 = none
float g_flSqBotHome[3];

int SideQuestBots_Job(int team, bool against)
{
	return (team - SQ_TEAM_RED) * 2 + (against ? 1 : 0);
}

static void SideQuestBots_SetPlayer(int who)
{
	if (who <= 0 || who > MaxClients || !IsClientInGame(who) || !IsPlayerAlive(who) || GetClientTeam(who) < SQ_TEAM_RED)
	{
		return;
	}
	int guard = SideQuestBots_Job(GetClientTeam(who), false), hunt = SideQuestBots_Job(SideQuest_Enemy(GetClientTeam(who)), true);
	g_SqBotJob[guard].type = SqBotJob_Player;
	g_SqBotJob[guard].who = who;
	g_SqBotJob[guard].reach = SQ_BOT_GUARD;
	strcopy(g_SqBotJob[guard].word, sizeof(SqBotJob::word), "guards");
	g_SqBotJob[hunt].type = SqBotJob_Player;
	g_SqBotJob[hunt].who = who;
	strcopy(g_SqBotJob[hunt].word, sizeof(SqBotJob::word), "hunts");
}

static void SideQuestBots_SetPlace(int job, const float at[3], float reach, const char[] word)
{
	g_SqBotJob[job].type = SqBotJob_Place;
	g_SqBotJob[job].at = at;
	g_SqBotJob[job].reach = reach;
	strcopy(g_SqBotJob[job].word, sizeof(SqBotJob::word), word);
}

/** Both teams go to the same place. */
static void SideQuestBots_SetBoth(const float at[3], float reach, const char[] word)
{
	SideQuestBots_SetPlace(SideQuestBots_Job(SQ_TEAM_RED, false), at, reach, word);
	SideQuestBots_SetPlace(SideQuestBots_Job(SQ_TEAM_BLU, false), at, reach, word);
}

static void SideQuestBots_SetType(int team, bool against, int type, const char[] word, int class = 0)
{
	int job = SideQuestBots_Job(team, against);
	g_SqBotJob[job].type = type;
	g_SqBotJob[job].class = class;
	strcopy(g_SqBotJob[job].word, sizeof(SqBotJob::word), word);
}

void SideQuestBots_NoJobs()
{
	for (int job = 0; job < SQ_BOT_JOBS; job++)
	{
		g_SqBotJob[job].type = SqBotJob_None;
	}
	g_iSqBotCarrier = 0;
}

/** Fills g_SqBotJob for the running contract, once a second. */
void SideQuestBots_FindJobs()
{
	float at[3];
	switch (g_iSqKind)
	{
		case SQ_KIND_ESCORT, SQ_KIND_PROTECT:
		{
			for (int slot = 0; slot < g_iSqNpcCount && slot < SQ_MAX_NPCS; slot++)
			{
				if (SideQuestNpc_Standing(slot))
				{
					SideQuestBots_SetPlayer(SideQuestNpc_Get(slot));
				}
			}
		}
		case SQ_KIND_WANTED:
		{
			SideQuestBots_SetPlayer(SideQuestWanted_Get());
		}
		case SQ_KIND_LASTSTAND:
		{
			if (!g_bSqRace)
			{
				SideQuestBots_SetPlayer(SideQuestLastStand_Marked());
			}
		}
		case SQ_KIND_HOTZONE, SQ_KIND_CRATE, SQ_KIND_CAPTURE, SQ_KIND_DEFUSE:
		{
			SideQuestBots_SetBoth(g_flSqZone, SQ_BOT_HOLD, "holds the zone");
		}
		case SQ_KIND_EXTRACT:
		{
			SideQuestBots_SetBoth(g_flSqZone, SQ_BOT_OUTSIDE, "guards the way out");
		}
		case SQ_KIND_CART:
		{
			SideQuestCart_Where(at);
			SideQuestBots_SetBoth(at, SQ_CART_REACH * 0.7, "pushes the cart");
		}
		case SQ_KIND_HEIST:
		{
			int carrier = SideQuestHeist_Case(at);
			SideQuestBots_SetBoth(at, SQ_PICKUP_REACH * 0.3, "goes for the case");
			if (carrier != 0)
			{
				SideQuestBots_NoJobs();
				SideQuestBots_SetPlayer(carrier);
				if (SideQuestBots_IsBot(carrier))
				{
					g_iSqBotCarrier = carrier;
					SideQuestHeist_DropOff(GetClientTeam(carrier), g_flSqBotHome);
				}
			}
		}
		case SQ_KIND_SUPPLY:
		{
			int carrier = SideQuestSupply_Carrier();
			if (carrier != 0)
			{
				SideQuestBots_SetPlayer(carrier);
			}
			else
			{
				SideQuestBots_SetBoth(g_flSqSupplyAt, SQ_BOT_HOLD, "guards the case");
			}
		}
	}
	for (int team = SQ_TEAM_RED; team <= SQ_TEAM_BLU; team++)
	{
		SideQuestBots_FindTeamJobs(team, SideQuest_Enemy(team));
	}
}

/** The kinds where each team has its own player, spot or score. */
static void SideQuestBots_FindTeamJobs(int team, int enemy)
{
	float at[3];
	bool plays = g_bSqRace || team == g_iSqTeam; // else only the other team has the contract
	switch (g_iSqKind)
	{
		case SQ_KIND_KING:
		{
			SideQuestBots_SetPlayer(SideQuestKing_Get(team));
		}
		case SQ_KIND_TARGET:
		{
			SideQuestBots_SetPlayer(SideQuestTarget_Get(team));
		}
		case SQ_KIND_LASTSTAND:
		{
			if (g_bSqRace)
			{
				SideQuestBots_SetPlayer(SideQuestDuel_Marked(team));
			}
		}
		case SQ_KIND_DEFEND:
		{
			SideQuestDuel_Copy(at, g_bSqRace ? g_flSqDuelSpot[team] : g_flSqZone);
			if (plays)
			{
				SideQuestBots_SetPlace(SideQuestBots_Job(team, false), at, SQ_BOT_HOLD, "holds the spot");
				SideQuestBots_SetPlace(SideQuestBots_Job(enemy, true), at, SQ_BOT_HOLD, "attacks the spot");
			}
		}
		case SQ_KIND_MEDIC:
		{
			int lane = g_bSqRace ? team - SQ_TEAM_RED : 0;
			if (!plays)
			{
				return;
			}
			if (SideQuestMedic_Lies(lane, at))
			{
				SideQuestBots_SetPlace(SideQuestBots_Job(team, false), at, 50.0, "revives the Medic");
				SideQuestBots_SetPlace(SideQuestBots_Job(enemy, true), at, SQ_BOT_HOLD, "attacks at the Medic");
			}
			else if (SideQuestNpc_Standing(lane))
			{
				SideQuestBots_SetPlayer(SideQuestNpc_Get(lane));
			}
		}
		case SQ_KIND_FORT:
		{
			if (!plays || EntRefToEntIndex(g_iSqFortRef[team]) == INVALID_ENT_REFERENCE)
			{
				return;
			}
			SideQuestBots_SetPlace(SideQuestBots_Job(team, false), g_flSqFortSpot[team], 300.0, "defends the fort");
			if (g_bSqFortLive)
			{
				SideQuestBots_SetType(enemy, true, SqBotJob_Fort, "attacks the fort");
				g_SqBotJob[SideQuestBots_Job(enemy, true)].prop = g_iSqFortRef[team];
			}
		}
		case SQ_KIND_LINE:
		{
			SideQuestBots_SetType(team, false, SqBotJob_Line, plays ? "goes to the line" : "goes over the line");
		}
		case SQ_KIND_GOLDRUSH, SQ_KIND_DUCKS:
		{
			SideQuestBots_SetType(team, false, SqBotJob_Pickup, g_iSqKind == SQ_KIND_DUCKS ? "goes for a duck" : "goes for the gold");
		}
		case SQ_KIND_PUMPKIN:
		{
			SideQuestBots_SetType(team, false, SqBotJob_Pumpkin, "goes for a pumpkin");
		}
		case SQ_KIND_CRITS, SQ_KIND_WAGER:
		{
			SideQuestBots_SetType(team, true, SqBotJob_Enemy, "hunts the enemy");
		}
		case SQ_KIND_DESTROY:
		{
			if (plays)
			{
				SideQuestBots_SetType(team, true, SqBotJob_Enemy, "hunts the class", g_bSqRace ? g_iSqDuelClass[team] : g_iSqTargetClass);
			}
		}
	}
}

/**
 * Where `client` goes for `job`: `at`, how near (`reach`), and whom (`who`) or what (`prop`, an entity) it fights there.
 * False when there is nothing now, such as no bar out.
 */
bool SideQuestBots_Where(int client, int job, float at[3], float &reach, int &who, int &prop)
{
	float origin[3];
	GetClientAbsOrigin(client, origin);
	who = 0;
	prop = 0;
	reach = 40.0;
	if (client == g_iSqBotCarrier)
	{
		at = g_flSqBotHome;
		return true;
	}
	switch (g_SqBotJob[job].type)
	{
		case SqBotJob_Player:
		{
			int goal = g_SqBotJob[job].who;
			if (!IsClientInGame(goal) || !IsPlayerAlive(goal))
			{
				return false;
			}
			GetClientAbsOrigin(goal, at);
			if ((job & 1) != 0)
			{
				who = goal;
			}
			else
			{
				reach = g_SqBotJob[job].reach;
			}
			return true;
		}
		case SqBotJob_Place:
		{
			at = g_SqBotJob[job].at;
			reach = g_SqBotJob[job].reach;
			return true;
		}
		case SqBotJob_Enemy:
		{
			who = SideQuestBots_Enemy(client, origin, g_SqBotJob[job].class, at);
			return who != 0;
		}
		case SqBotJob_Pickup:
		{
			reach = SQ_PICKUP_REACH * 0.3;
			return SideQuestPickups_Nearest(origin, at);
		}
		case SqBotJob_Pumpkin:
		{
			prop = SideQuestPumpkin_Nearest(origin, at);
			return prop != 0;
		}
		case SqBotJob_Line:
		{
			// Each team walks into the other one's half; the line runs from g_iSqTeam's enemy's side to its own.
			bool over = g_bSqRace ? !g_bSqLineScored[client] : GetClientTeam(client) != g_iSqTeam;
			SideQuestDuel_Copy(at, g_flSqLineMid);
			if (over)
			{
				float way = GetClientTeam(client) == g_iSqTeam ? -SQ_BOT_OVER : SQ_BOT_OVER;
				at[0] += g_flSqLineAcross[0] * way;
				at[1] += g_flSqLineAcross[1] * way;
			}
			else
			{
				reach = SQ_BOT_HOLD;
			}
			return true;
		}
		case SqBotJob_Fort:
		{
			int fort = EntRefToEntIndex(g_SqBotJob[job].prop);
			if (fort == INVALID_ENT_REFERENCE)
			{
				return false;
			}
			prop = fort;
			GetEntPropVector(fort, Prop_Data, "m_vecAbsOrigin", at);
			return true;
		}
	}
	return false;
}

/** The nearest living enemy of `client`, of `class` when it is not 0; a cloaked or disguised Spy is left alone. */
static int SideQuestBots_Enemy(int client, const float origin[3], int class, float at[3])
{
	int best, enemy = SideQuest_Enemy(GetClientTeam(client));
	float nearest, pos[3];
	for (int other = 1; other <= MaxClients; other++)
	{
		if (!SideQuest_IsLiving(other, enemy) || (class != 0 && view_as<int>(TF2_GetPlayerClass(other)) != class)
			|| TF2_IsPlayerInCondition(other, TFCond_Cloaked) || TF2_IsPlayerInCondition(other, TFCond_Disguised))
		{
			continue;
		}
		GetClientAbsOrigin(other, pos);
		float distance = GetVectorDistance(origin, pos);
		if (best == 0 || distance < nearest)
		{
			best = other;
			nearest = distance;
			at = pos;
		}
	}
	return best;
}
