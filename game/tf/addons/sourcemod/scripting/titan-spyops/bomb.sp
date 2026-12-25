// titan-spyops: the bomb, its zone and each team's bar (the rules of the `defuse` team contract). It lies there from the
// start, but only a team that heard the clerk sees its marker and its ring and can work on it.

#define BOMB_MODEL "models/props_td/atom_bomb.mdl"
#define BOMB_RING "materials/sprites/laserbeam.vmt"
#define BOMB_SOUND_BOOM "mvm/mvm_bomb_explode.wav"
#define BOMB_SOUND_BEEP "buttons/blip1.wav"
#define BOMB_BLAST "ExplosionCore_buildings"
#define BOMB_FLASH "ExplosionCore_MidAir"
#define BOMB_MARK_ID 37913
#define BOMB_MARK_HEIGHT 80.0

static int s_iBomb = INVALID_ENT_REFERENCE;
static int s_iRing;        // the ring's sprite
static float s_flBomb[3];
static float s_flGoal;     // defuse seconds to fill
static float s_flHeld[2];  // each team's

void Bomb_Precache()
{
	PrecacheModel(BOMB_MODEL, true);
	s_iRing = PrecacheModel(BOMB_RING, true);
	PrecacheSound(BOMB_SOUND_BOOM, true);
	PrecacheSound(BOMB_SOUND_BEEP, true);
	Titan_PrecacheParticle(BOMB_BLAST);
	Titan_PrecacheParticle(BOMB_FLASH);
}

bool Bomb_Place(const float at[3])
{
	s_flBomb[0] = at[0];
	s_flBomb[1] = at[1];
	s_flBomb[2] = at[2];
	s_flHeld[0] = 0.0;
	s_flHeld[1] = 0.0;
	s_flGoal = SideQuest_DefuseHold(Spy_CountPeople(0) + Spy_CountPeople(1));
	s_iBomb = Spy_Prop(BOMB_MODEL, "", "255 255 255", s_flBomb, GetRandomFloat(0.0, 360.0));
	return s_iBomb != INVALID_ENT_REFERENCE;
}

void Bomb_Remove()
{
	Spy_RemoveProp(s_iBomb);
	for (int i = 1; i <= MaxClients; i++)
	{
		if (Spy_IsPerson(i))
		{
			Spy_Unmark(i, BOMB_MARK_ID);
		}
	}
}

/** Every half second: both bars. The team that filled its own (0 RED, 1 BLU), or -1. */
int Bomb_Tick()
{
	int people[2], all[2];
	for (int i = 1; i <= MaxClients; i++)
	{
		int team = Bomb_TeamAt(i, RULES_BOMB_RADIUS);
		if (team < 0)
		{
			continue;
		}
		all[team]++;
		people[team] += IsFakeClient(i) ? 0 : 1; // bots are in the way, they do not defuse
	}
	for (int team = 0; team < 2; team++)
	{
		if (g_Stage[team] != SpyStage_Bomb)
		{
			continue;
		}
		s_flHeld[team] = Rules_DefuseStep(s_flHeld[team], s_flGoal, people[team], all[1 - team], SPY_TICK, g_bWire[team]);
		if (people[team] > 0)
		{
			Bomb_Credit(team);
		}
	}
	return Rules_Winner(s_flHeld[0], s_flHeld[1], s_flGoal);
}

/** The team of somebody alive and visible within `radius` of the bomb, or -1. */
static int Bomb_TeamAt(int client, float radius)
{
	int team = Spy_Team(client);
	if (team < 0 || !IsPlayerAlive(client) || Titan_IsInvisible(client))
	{
		return -1;
	}
	float pos[3];
	GetClientAbsOrigin(client, pos);
	return Rules_InZone(pos, s_flBomb, radius) ? team : -1;
}

static void Bomb_Credit(int team)
{
	for (int i = 1; i <= MaxClients; i++)
	{
		if (Bomb_TeamAt(i, RULES_BOMB_RADIUS) == team)
		{
			Reward_Help(i, 1);
		}
	}
}

/** Who shoots somebody off the bomb has helped too, once their team knows where it is. */
void Bomb_OnDeath(int victim, int attacker)
{
	int team = Spy_Team(attacker);
	if (attacker == victim || team < 0 || g_Stage[team] != SpyStage_Bomb || Spy_Team(victim) != 1 - team)
	{
		return;
	}
	float pos[3];
	GetClientAbsOrigin(victim, pos);
	if (Rules_InZone(pos, s_flBomb, RULES_BOMB_RADIUS * 2.0))
	{
		Reward_Help(attacker, RULES_HELP_TICKS);
	}
}

int Bomb_Percent(int team)
{
	return Rules_Percent(s_flHeld[team], s_flGoal);
}

void Bomb_Mark()
{
	for (int i = 1; i <= MaxClients; i++)
	{
		if (Spy_Plays(i) && g_Stage[Spy_Team(i)] == SpyStage_Bomb)
		{
			Spy_Mark(i, BOMB_MARK_ID, s_flBomb, BOMB_MARK_HEIGHT, "The bomb: stand here to defuse it");
		}
	}
}

/** Once a second: the edge of the zone, for the teams that know it. */
void Bomb_Ring()
{
	int clients[MAXPLAYERS + 1], count = 0;
	for (int i = 1; i <= MaxClients; i++)
	{
		if (Spy_Plays(i) && g_Stage[Spy_Team(i)] == SpyStage_Bomb)
		{
			clients[count++] = i;
		}
	}
	if (count == 0 || s_iRing <= 0)
	{
		return;
	}
	float at[3];
	at = s_flBomb;
	at[2] += 8.0;
	int color[4] = { 224, 218, 102, 200 };
	TE_SetupBeamRingPoint(at, RULES_BOMB_RADIUS * 2.0 - 2.0, RULES_BOMB_RADIUS * 2.0, s_iRing, 0, 0, 10, 1.1, 6.0, 0.0, color, 0, 0);
	TE_Send(clients, count);
}

/** Heard only near the bomb: a hint for who has not found the clerk. */
void Bomb_Beep()
{
	EmitSoundToAll(BOMB_SOUND_BEEP, SOUND_FROM_WORLD, SNDCHAN_AUTO, SNDLEVEL_NORMAL, SND_NOFLAGS, SNDVOL_NORMAL, SNDPITCH_NORMAL, -1, s_flBomb);
}

/** The clock ran out. It looks and sounds like it, and hurts nobody. */
void Bomb_Explode()
{
	float at[3];
	at = s_flBomb;
	at[2] += 30.0;
	Titan_CreateParticleAt(BOMB_BLAST, at, 5.0);
	Titan_CreateParticleAt(BOMB_FLASH, at, 5.0);
	EmitSoundToAll(BOMB_SOUND_BOOM);
}
