// titan-consumables: "Be the Horsemann" (#1904): what the Horseless Headless
// Horsemann of TF2 does, for a player. His axe (playerboss_body.sp gives the
// Headtaker its damage and reach) kills a normal player with one hit and cracks
// the floor, Boo! scares both teams, and his heavy steps shake the ground. The
// sounds are TF2's own, precached with the Horsemann Egg (Horsemann_Precache).

#define PLAYERHORSE_BOO_RANGE 500.0
#define PLAYERHORSE_BOO_GESTURE 1526 // ACT_MP_GESTURE_VC_HANDMOUTH_ITEM1, the "boo" of his model
#define PLAYERHORSE_AXE_LANDS 0.3    // seconds from the swing to the floor
#define PLAYERHORSE_STEP_GAP 0.25

static float s_flHorseStepAt;
static float s_flHorsePainAt;
static float s_flHorseLaughAt;

void PlayerHorse_Begin(int client)
{
	float pos[3];
	GetClientAbsOrigin(client, pos);
	s_flHorseStepAt = 0.0;
	s_flHorsePainAt = 0.0;
	s_flHorseLaughAt = GetEngineTime() + 20.0;
	Cons_Particle(pos, "halloween_boss_summon", 5.0);
	EmitGameSoundToAll("Halloween.HeadlessBossSpawnRumble", client);
	EmitGameSoundToAll("Halloween.HeadlessBossSpawn");
	PlayerBoss_Animate(client, "spawn");
	PlayerBoss_Shake(client, 1000.0, 15.0, 1.5);
}

void PlayerHorse_Died(const float pos[3])
{
	Cons_Particle(pos, "halloween_boss_death", 5.0);
	EmitGameSoundToAll("Halloween.HeadlessBossDying");
	EmitGameSoundToAll("Halloween.HeadlessBossDeath");
}

/** Every PLAYERBOSS_TICK: the Headtaker counts no heads (they would make him faster), and now and then he laughs. */
void PlayerHorse_Tick(int client)
{
	if (GetEntProp(client, Prop_Send, "m_iDecapitations") != 0)
	{
		SetEntProp(client, Prop_Send, "m_iDecapitations", 0);
	}
	float now = GetEngineTime();
	if (now >= s_flHorseLaughAt)
	{
		s_flHorseLaughAt = now + GetRandomFloat(20.0, 35.0);
		EmitGameSoundToAll("Halloween.HeadlessBossLaugh", client);
	}
}

/** Players of both teams who see him run for three seconds. */
void PlayerHorse_Boo(int client)
{
	float pos[3], distance;
	GetClientAbsOrigin(client, pos);
	PlayerBoss_Gesture(client, PLAYERHORSE_BOO_GESTURE);
	EmitGameSoundToAll("Halloween.HeadlessBossBoo", client);
	for (int victim = 1; victim <= MaxClients; victim++)
	{
		if (PlayerBoss_Reaches(client, victim, pos, PLAYERHORSE_BOO_RANGE, distance))
		{
			TF2_StunPlayer(victim, 3.0, _, TF_STUNFLAGS_GHOSTSCARE, client);
		}
	}
}

/** A swing of the axe: his shout, then the blade on the floor. */
void PlayerHorse_OnSwing(int client)
{
	EmitGameSoundToAll("Halloween.HeadlessBossAttack", client);
	CreateTimer(PLAYERHORSE_AXE_LANDS, Timer_PlayerHorseAxe, g_iPBossUser, TIMER_FLAG_NO_MAPCHANGE);
}

public Action Timer_PlayerHorseAxe(Handle timer, int userid)
{
	int client = g_iPBossClient;
	if (userid != g_iPBossUser || !PlayerBoss_IsOn(client) || !IsPlayerAlive(client))
	{
		return Plugin_Stop;
	}
	float angles[3], forwards[3], start[3], end[3];
	GetClientEyeAngles(client, angles);
	angles[0] = 0.0;
	GetAngleVectors(angles, forwards, NULL_VECTOR, NULL_VECTOR);
	GetClientEyePosition(client, start);
	ScaleVector(forwards, 90.0);
	AddVectors(start, forwards, start);
	end = start;
	end[2] -= 130.0;
	TR_TraceRayFilter(start, end, MASK_SOLID, RayType_EndPoint, Giant_TraceWorld, client);
	if (TR_StartSolid() || !TR_DidHit())
	{
		return Plugin_Stop; // a wall in front, or no floor under the blade
	}
	TR_GetEndPosition(end);
	Cons_Particle(end, "halloween_boss_axe_hit_world", 3.0);
	EmitGameSoundToAll("Halloween.HeadlessBossAxeHitWorld", client);
	PlayerBoss_Shake(client, 1000.0, 12.0, 0.8);
	return Plugin_Stop;
}

/** He takes damage. */
void PlayerHorse_OnHurt(int client)
{
	float now = GetEngineTime();
	if (now >= s_flHorsePainAt)
	{
		s_flHorsePainAt = now + 3.0;
		EmitGameSoundToAll("Halloween.HeadlessBossPain", client);
	}
}

/** In place of a footstep of the class (PlayerBoss_OnSound), one frame later: a sound may not start inside the sound hook. */
void PlayerHorse_Step(int client)
{
	float now = GetEngineTime();
	if (now >= s_flHorseStepAt)
	{
		s_flHorseStepAt = now + PLAYERHORSE_STEP_GAP;
		RequestFrame(Frame_PlayerHorseStep, GetClientUserId(client));
	}
}

public void Frame_PlayerHorseStep(int userid)
{
	int client = g_iPBossClient;
	if (userid == g_iPBossUser && PlayerBoss_IsOn(client) && IsPlayerAlive(client))
	{
		EmitGameSoundToAll("Halloween.HeadlessBossFootfalls", client);
		PlayerBoss_Shake(client, 500.0, 4.0, 0.4);
	}
}
