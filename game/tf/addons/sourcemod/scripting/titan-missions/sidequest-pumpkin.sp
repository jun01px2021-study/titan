// titan-missions: the Pumpkin harvest race (#941 item 9). Stock TF2 pumpkin
// bombs (tf_pumpkin_bomb, the Halloween ones: any hit sets them off) appear
// at free nav spots (titan/spots.inc: never in a spawn room or on the map's
// objectives, away from players), half on each team's side. Every enemy
// killed by a pumpkin blast scores for the team of the player who set it off
// (bots too, only humans are paid). Blown pumpkins are topped up every
// SQ_PUMPKIN_REFILL seconds, 6 to 12 out at once (more with more players).
// When the clock (titan_sidequests_pumpkin_seconds, 120 s) runs out the team
// with more pumpkin kills wins; a tie or no score fails. The pumpkins left
// are removed at the end, on round end, on map change and on unload.
// Needs <titan/common/particle> (Titan_PrecacheParticle), included by titan-missions.sp.

#define SQ_PUMPKIN_CLASS "tf_pumpkin_bomb"
#define SQ_PUMPKIN_NAME "titan_sidequest_pumpkin"
#define SQ_PUMPKIN_MODEL "models/props_halloween/pumpkin_explode.mdl"
#define SQ_PUMPKIN_SOUND "Halloween.PumpkinExplode"
#define SQ_PUMPKIN_PARTICLE "pumpkin_explode"
#define SQ_PUMPKIN_REFILL 10.0
#define SQ_PUMPKIN_APART 200.0          // a new pumpkin stays this far from one still out
#define SQ_PUMPKIN_ENTITY_MARGIN 256    // free edicts kept for the map and the game

static int s_iSqPumpkins[SQ_PUMPKIN_MAX];
static int s_iSqPumpkinTarget;
static float s_flSqPumpkinNext;

/** The old map's entities are gone; the bomb's model, sound and blast are precached (no late precache mid-round). */
void SideQuestPumpkin_OnMapStart()
{
	for (int i = 0; i < SQ_PUMPKIN_MAX; i++)
	{
		s_iSqPumpkins[i] = INVALID_ENT_REFERENCE;
	}
	PrecacheModel(SQ_PUMPKIN_MODEL, true);
	PrecacheScriptSound(SQ_PUMPKIN_SOUND);
	Titan_PrecacheParticle(SQ_PUMPKIN_PARTICLE);
}

/** Pumpkins still out; `openSlot` gets an empty slot (-1 when full). */
static int SideQuestPumpkin_Count(int &openSlot)
{
	int count = 0;
	openSlot = -1;
	for (int i = 0; i < SQ_PUMPKIN_MAX; i++)
	{
		if (EntRefToEntIndex(s_iSqPumpkins[i]) != INVALID_ENT_REFERENCE)
		{
			count++;
		}
		else
		{
			s_iSqPumpkins[i] = INVALID_ENT_REFERENCE;
			if (openSlot == -1)
			{
				openSlot = i;
			}
		}
	}
	return count;
}

/** True when `spot` is at least SQ_PUMPKIN_APART from every pumpkin still out. */
static bool SideQuestPumpkin_Clear(const float spot[3])
{
	float pos[3];
	for (int i = 0; i < SQ_PUMPKIN_MAX; i++)
	{
		int pumpkin = EntRefToEntIndex(s_iSqPumpkins[i]);
		if (pumpkin == INVALID_ENT_REFERENCE)
		{
			continue;
		}
		GetEntPropVector(pumpkin, Prop_Data, "m_vecAbsOrigin", pos);
		if (GetVectorDistance(pos, spot) < SQ_PUMPKIN_APART)
		{
			return false;
		}
	}
	return true;
}

/** One stock pumpkin bomb standing on `spot`, kept in `slot`. */
static bool SideQuestPumpkin_Spawn(const float spot[3], int slot)
{
	int pumpkin = CreateEntityByName(SQ_PUMPKIN_CLASS);
	if (pumpkin == -1)
	{
		return false;
	}
	float angles[3];
	angles[1] = GetRandomFloat(0.0, 360.0);
	DispatchKeyValue(pumpkin, "targetname", SQ_PUMPKIN_NAME);
	TeleportEntity(pumpkin, spot, angles, NULL_VECTOR);
	if (!DispatchSpawn(pumpkin))
	{
		RemoveEntity(pumpkin);
		return false;
	}
	s_iSqPumpkins[slot] = EntIndexToEntRef(pumpkin);
	return true;
}

/** Up to `want` spots on `side` (any side when it is TitanSpotSide_Any); returns how many were placed. */
static int SideQuestPumpkin_Place(int want, TitanSpotSide side)
{
	if (want <= 0)
	{
		return 0;
	}
	TitanSpotOptions opt;
	opt.Init();
	opt.count = want > SQ_PUMPKIN_MAX ? SQ_PUMPKIN_MAX : want;
	opt.minSpacing = 384.0;
	opt.playerClear = 256.0;
	opt.side = QL_SingleTeam() != -1 ? TitanSpotSide_Any : side;
	opt.remember = false;
	float spots[SQ_PUMPKIN_MAX][3];
	TitanSpotSource sources[SQ_PUMPKIN_MAX];
	int found = TitanSpots_Find(spots, sources, opt);
	int placed = 0;
	int openSlot;
	for (int i = 0; i < found; i++)
	{
		SideQuestPumpkin_Count(openSlot);
		if (openSlot == -1)
		{
			break;
		}
		if (SideQuestPumpkin_Clear(spots[i]) && SideQuestPumpkin_Spawn(spots[i], openSlot))
		{
			placed++;
		}
	}
	return placed;
}

/** Tops the pumpkins up to the target, half on each side, the rest anywhere; returns how many were placed. */
static int SideQuestPumpkin_Fill()
{
	if (GetEntityCount() > GetMaxEntities() - SQ_PUMPKIN_ENTITY_MARGIN)
	{
		return 0;
	}
	int openSlot;
	int missing = s_iSqPumpkinTarget - SideQuestPumpkin_Count(openSlot);
	if (missing <= 0)
	{
		return 0;
	}
	int placed = SideQuestPumpkin_Place(missing / 2, TitanSpotSide_Red);
	placed += SideQuestPumpkin_Place(missing - missing / 2, TitanSpotSide_Blue);
	if (placed < missing)
	{
		placed += SideQuestPumpkin_Place(missing - placed, TitanSpotSide_Any);
	}
	return placed;
}

bool SideQuestPumpkin_Setup(char[] why, int maxlen)
{
	if (GetEntityCount() > GetMaxEntities() - SQ_PUMPKIN_ENTITY_MARGIN)
	{
		strcopy(why, maxlen, "the map is near the entity limit");
		return false;
	}
	SideQuestPumpkin_Remove();
	s_iSqPumpkinTarget = SideQuest_PumpkinTarget(SideQuest_CountPlaying());
	if (SideQuestPumpkin_Fill() == 0)
	{
		strcopy(why, maxlen, "no openSlot spots for pumpkins on this map");
		return false;
	}
	s_flSqPumpkinNext = GetGameTime() + SQ_PUMPKIN_REFILL;
	strcopy(g_sSqGoal, SQ_GOAL_LEN, "Blow up pumpkin bombs next to the other team: more pumpkin kills wins");
	return true;
}

int SideQuestPumpkin_Tick(bool timeUp, char[] status, int maxlen, char[] why, int whyLen)
{
	if (!timeUp && GetGameTime() >= s_flSqPumpkinNext)
	{
		s_flSqPumpkinNext = GetGameTime() + SQ_PUMPKIN_REFILL;
		SideQuestPumpkin_Fill();
	}
	int openSlot;
	int out = SideQuestPumpkin_Count(openSlot);
	char score[48];
	SideQuest_KillScoreText(g_flSqRaceScore[SQ_TEAM_RED], g_flSqRaceScore[SQ_TEAM_BLU], "pumpkin kills", score, sizeof(score));
	FormatEx(status, maxlen, "%s, %d pumpkin%s out", score, out, out == 1 ? "" : "s");
	if (!timeUp)
	{
		return 0;
	}
	return SideQuestRace_Decide(SideQuest_RaceWinner(g_flSqRaceScore[SQ_TEAM_RED], g_flSqRaceScore[SQ_TEAM_BLU]), why, whyLen);
}

/** An enemy killed by a pumpkin blast scores for the team of the player TF2 credits (who set it off). */
void SideQuestPumpkin_OnDeath(int victim, int attacker, int customkill, int inflictor)
{
	if (!SideQuestKills_IsEnemyKill(victim, attacker))
	{
		return;
	}
	bool bomb = false;
	if (inflictor > MaxClients && IsValidEntity(inflictor))
	{
		char classname[32];
		GetEntityClassname(inflictor, classname, sizeof(classname));
		bomb = StrEqual(classname, SQ_PUMPKIN_CLASS);
	}
	if (!SideQuest_IsPumpkinKill(customkill, bomb))
	{
		return;
	}
	g_flSqRaceScore[SideQuestKills_Team(attacker)] += 1.0;
	SideQuestKills_Credit(attacker);
}

/** A marker over each pumpkin still out (the first SQ_ANNOTATION_TARGETS). */
void SideQuestPumpkin_Markers()
{
	float pos[3];
	int marked = 0;
	for (int i = 0; i < SQ_PUMPKIN_MAX && marked < SQ_ANNOTATION_TARGETS; i++)
	{
		int pumpkin = EntRefToEntIndex(s_iSqPumpkins[i]);
		if (pumpkin == INVALID_ENT_REFERENCE)
		{
			continue;
		}
		GetEntPropVector(pumpkin, Prop_Data, "m_vecAbsOrigin", pos);
		SideQuestHud_Mark(SQ_ANNOTATION_ID + 10 + marked, 0, pos, "Pumpkin bomb");
		marked++;
	}
	for (int id = marked; id < SQ_ANNOTATION_TARGETS; id++)
	{
		SideQuestHud_Hide(SQ_ANNOTATION_ID + 10 + id); // a blown pumpkin's marker goes at once
	}
}

/** Every pumpkin still out goes (removed, not set off). */
void SideQuestPumpkin_Remove()
{
	for (int i = 0; i < SQ_PUMPKIN_MAX; i++)
	{
		int pumpkin = EntRefToEntIndex(s_iSqPumpkins[i]);
		if (pumpkin != INVALID_ENT_REFERENCE && pumpkin > MaxClients)
		{
			RemoveEntity(pumpkin);
		}
		s_iSqPumpkins[i] = INVALID_ENT_REFERENCE;
	}
	s_iSqPumpkinTarget = 0;
}
