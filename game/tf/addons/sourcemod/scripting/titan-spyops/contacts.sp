// titan-spyops: the three contacts. A contact talks to the team of whoever stands next to it: the whole team reads each
// line in its chat, and a marker shows every team only the contacts it still needs.

#define CONTACT_HANDLER 0
#define CONTACT_CLERK 1
#define CONTACT_MAKER 2 // the clockmaker: optional
#define CONTACT_COUNT 3
#define CONTACT_LINES 3
#define CONTACT_MARK_ID 37910 // and the two after it
#define CONTACT_MARK_HEIGHT 95.0
#define CONTACT_POSE "stand_MELEE" // every class model has it

static const char s_sNames[CONTACT_COUNT][] = { "Agent Thimble", "Ledger", "Patch" };
static const char s_sMarks[CONTACT_COUNT][] = { "Agent Thimble: your briefing", "Ledger, the night clerk", "Patch, the clockmaker (optional)" };
static const char s_sModels[CONTACT_COUNT][] = { "models/player/spy.mdl", "models/player/engineer.mdl", "models/player/medic.mdl" };
static const char s_sColors[CONTACT_COUNT][] = { "190 190 200", "215 200 160", "170 205 180" };

/** What they say, CONTACT_LINES each. */
static const char s_sLines[CONTACT_COUNT * CONTACT_LINES][] =
{
	"Quiet, crew. A hoarder called the Squirrel has bought thousands of crates, all on credit.",
	"Tonight he blows up the depot with everybody else's crates. Then his are the only ones left, and he names the price.",
	"His bomb is already here. Ledger, the night clerk, saw it go by: find him. Patch knows how it is wired.",

	"I only count crates. Tonight I counted one too many, and it ticks.",
	"Two men put it down and signed for it as 'Mister Acorn'. I never forget a bad signature.",
	"I marked it for you. Stand by it to defuse it, and keep the other crew away!",

	"The Squirrel had me build him an alarm clock. Nobody needs an alarm clock that heavy.",
	"Leave the red wire alone. It only rings the bell.",
	"Cut the yellow one. Now your crew works twice as fast."
};

static int s_iProps[CONTACT_COUNT] = { INVALID_ENT_REFERENCE, ... };
static float s_flAt[CONTACT_COUNT][3];
static int s_iHeard[2][CONTACT_COUNT]; // half seconds each team has listened

void Contacts_Precache()
{
	for (int i = 0; i < CONTACT_COUNT; i++)
	{
		PrecacheModel(s_sModels[i], true);
	}
}

/** The contacts on the first CONTACT_COUNT of `spots`. False when one could not be made: call Contacts_Remove. */
bool Contacts_Place(const float spots[][3])
{
	for (int i = 0; i < CONTACT_COUNT; i++)
	{
		for (int axis = 0; axis < 3; axis++)
		{
			s_flAt[i][axis] = spots[i][axis];
		}
		s_iHeard[0][i] = 0;
		s_iHeard[1][i] = 0;
		s_iProps[i] = Spy_Prop(s_sModels[i], CONTACT_POSE, s_sColors[i], s_flAt[i], GetRandomFloat(0.0, 360.0));
		if (s_iProps[i] == INVALID_ENT_REFERENCE)
		{
			return false;
		}
	}
	return true;
}

void Contacts_Remove()
{
	for (int i = 0; i < CONTACT_COUNT; i++)
	{
		Spy_RemoveProp(s_iProps[i]);
		Contacts_Unmark(-1, i);
	}
}

/** Does this team still have to (or may it) hear this contact? */
static bool Contacts_Wanted(int team, int contact)
{
	switch (contact)
	{
		case CONTACT_HANDLER: return g_Stage[team] == SpyStage_Handler;
		case CONTACT_CLERK: return g_Stage[team] == SpyStage_Clerk;
	}
	return g_Stage[team] != SpyStage_Handler && !g_bWire[team];
}

/** Every half second. */
void Contacts_Tick()
{
	for (int team = 0; team < 2; team++)
	{
		for (int i = 0; i < CONTACT_COUNT; i++)
		{
			if (!Contacts_Wanted(team, i) || !Contacts_Listens(team, i))
			{
				continue;
			}
			s_iHeard[team][i]++;
			int line = Rules_TalkLine(s_iHeard[team][i]);
			if (line >= 0 && line < CONTACT_LINES)
			{
				Contacts_Say(team, i, line);
			}
			if (Rules_TalkDone(s_iHeard[team][i], CONTACT_LINES))
			{
				Contacts_Heard(team, i);
			}
		}
	}
}

/** Is somebody of the team next to the contact? They get the credit, and the contact turns to one of them. */
static bool Contacts_Listens(int team, int contact)
{
	int face = 0;
	float pos[3];
	for (int i = 1; i <= MaxClients; i++)
	{
		if (!Spy_Plays(i) || Spy_Team(i) != team || !IsPlayerAlive(i))
		{
			continue;
		}
		GetClientAbsOrigin(i, pos);
		if (Rules_InZone(pos, s_flAt[contact], RULES_TALK_RADIUS))
		{
			face = i;
			Reward_Help(i, 1);
		}
	}
	int prop = EntRefToEntIndex(s_iProps[contact]);
	if (face != 0 && prop != INVALID_ENT_REFERENCE && prop > MaxClients)
	{
		float way[3], angles[3];
		GetClientAbsOrigin(face, pos);
		MakeVectorFromPoints(s_flAt[contact], pos, way);
		angles[1] = RadToDeg(ArcTangent2(way[1], way[0]));
		TeleportEntity(prop, NULL_VECTOR, angles, NULL_VECTOR);
	}
	return face != 0;
}

static void Contacts_Say(int team, int contact, int line)
{
	for (int i = 1; i <= MaxClients; i++)
	{
		if (Spy_Plays(i) && Spy_Team(i) == team)
		{
			Titan_PrintPlain(i, TITAN_COLOR_GOLD ... "%s" ... TITAN_COLOR_DEFAULT ... ": %s", s_sNames[contact], s_sLines[contact * CONTACT_LINES + line]);
		}
	}
	Spy_Sound(team, SPY_SOUND_LINE);
}

static void Contacts_Heard(int team, int contact)
{
	switch (contact)
	{
		case CONTACT_HANDLER: g_Stage[team] = SpyStage_Clerk;
		case CONTACT_CLERK: g_Stage[team] = SpyStage_Bomb;
		default: g_bWire[team] = true;
	}
	Spy_Sound(team, SPY_SOUND_HEARD);
	Contacts_Unmark(team, contact);
	Contacts_Mark();
	Bomb_Mark();
}

/** Each team sees the contacts it still needs. */
void Contacts_Mark()
{
	for (int i = 1; i <= MaxClients; i++)
	{
		if (!Spy_Plays(i))
		{
			continue;
		}
		for (int contact = 0; contact < CONTACT_COUNT; contact++)
		{
			if (Contacts_Wanted(Spy_Team(i), contact))
			{
				Spy_Mark(i, CONTACT_MARK_ID + contact, s_flAt[contact], CONTACT_MARK_HEIGHT, s_sMarks[contact]);
			}
		}
	}
}

/** `team` -1: for everybody. */
static void Contacts_Unmark(int team, int contact)
{
	for (int i = 1; i <= MaxClients; i++)
	{
		if (Spy_IsPerson(i) && (team == -1 || Spy_Team(i) == team))
		{
			Spy_Unmark(i, CONTACT_MARK_ID + contact);
		}
	}
}
