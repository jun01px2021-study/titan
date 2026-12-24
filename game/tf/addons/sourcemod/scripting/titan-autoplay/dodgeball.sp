// titan-autoplay: Dodgeball (#1417). The maps have no nav mesh and no goal to
// walk to, so the bot stays where the player stands, looks at the rocket that
// arrives first and airblasts it. The mode's own plugin steers the rocket after
// that. It misses now and then, and more often the longer a rocket is passed
// around, so a round with an AFK player still ends.

#define DODGEBALL_REACH 200.0    // an airblast reaches a rocket this near the eyes
#define DODGEBALL_NEAR 250.0     // this near it counts wherever it flies
#define DODGEBALL_MISS 5         // percent of rockets it lets through
#define DODGEBALL_MISS_TURN 4    // and this much more for each deflection so far
#define DODGEBALL_MISS_MOST 70

void Dodgeball_Act(int client, const float eye[3], Act act)
{
	act.weapon = GetPlayerWeaponSlot(client, TFWeaponSlot_Primary);
	act.cone = 40.0;
	float speed;
	int rocket = Dodgeball_Rocket(client, eye, act.at, speed);
	if (rocket == -1)
	{
		return;
	}
	act.look = true;
	float next = GetVectorDistance(eye, act.at) - speed * GetTickInterval();
	if (next <= DODGEBALL_REACH && !Dodgeball_Misses(client, rocket))
	{
		act.fire = IN_ATTACK2;
	}
}

/** The enemy rocket that reaches the player first, where it is and how fast; -1 without one. */
static int Dodgeball_Rocket(int client, const float eye[3], float at[3], float &speed)
{
	static const char kinds[][] = { "tf_projectile_rocket", "tf_projectile_sentryrocket" };
	int team = GetClientTeam(client);
	int best = -1;
	float bestTime = 1000000.0, pos[3], vel[3], to[3];
	for (int k = 0; k < sizeof(kinds); k++)
	{
		int entity = -1;
		while ((entity = FindEntityByClassname(entity, kinds[k])) != -1)
		{
			if (GetEntProp(entity, Prop_Send, "m_iTeamNum") == team)
			{
				continue;
			}
			GetEntPropVector(entity, Prop_Data, "m_vecAbsOrigin", pos);
			GetEntPropVector(entity, Prop_Data, "m_vecAbsVelocity", vel);
			MakeVectorFromPoints(pos, eye, to);
			float dist = NormalizeVector(to, to);
			float fast = NormalizeVector(vel, vel);
			if (dist > DODGEBALL_NEAR && GetVectorDotProduct(vel, to) < 0.6)
			{
				continue; // on its way to somebody else
			}
			float time = dist / (fast > 100.0 ? fast : 100.0);
			if (time < bestTime)
			{
				bestTime = time;
				best = entity;
				at = pos;
				speed = fast;
			}
		}
	}
	return best;
}

/** One answer per rocket and deflection: the same every tick until somebody turns the rocket. */
static bool Dodgeball_Misses(int client, int rocket)
{
	int turns = HasEntProp(rocket, Prop_Send, "m_iDeflected") ? GetEntProp(rocket, Prop_Send, "m_iDeflected") : 0;
	int chance = DODGEBALL_MISS + DODGEBALL_MISS_TURN * turns;
	if (chance > DODGEBALL_MISS_MOST)
	{
		chance = DODGEBALL_MISS_MOST;
	}
	int roll = (EntIndexToEntRef(rocket) ^ (turns * 7919) ^ (client * 104729)) * 1103515245 + 12345;
	return ((roll >>> 16) & 0x7FFF) % 100 < chance;
}
