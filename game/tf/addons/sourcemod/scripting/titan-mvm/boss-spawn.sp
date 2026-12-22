// titan-mvm: where and how a Halloween boss comes into an MvM wave (#883, ported from Renown's
// bosses.inc and bosses_summon.inc, AGPL-3.0). Picks a spawn spot, sets TF2's own boss
// lifetimes, spawns MONOCULUS! or Merasmus, or raises the Skeleton King with a skeleton
// spawner, and precaches what they need. The wave flow is in boss.sp.

#define BOSS_LIFETIME_CVARS 3
#define BOSS_KING_WAIT 3.0     // how long the Skeleton King spawner gets to raise the king
#define BOSS_KING_RANGE 96.0   // a skeleton this close to the spawner is the king
#define BOSS_SPOT_SAMPLES 14   // robots looked at for a spawn spot
#define BOSS_EYE_LIFT 64.0     // MONOCULUS! floats this much over the spot
#define BOSS_HALLOWEEN_TEAM 5  // MONOCULUS! on this team is the real boss, not the spell one

static const char g_sBossModels[][] =
{
	"models/props_halloween/halloween_demoeye.mdl",
	"models/props_halloween/eyeball_projectile.mdl",
	"models/bots/merasmus/merasmus.mdl",
	"models/props_halloween/bombonomicon.mdl",
	"models/props_lakeside_event/bomb_temp.mdl",
	"models/props_lakeside_event/bomb_temp_hat.mdl",
	"models/bots/skeleton_sniper_boss/skeleton_sniper_boss.mdl"
};

static const char g_sBossSounds[][] =
{
	"Halloween.EyeballBossAcquiredVictim", "Halloween.EyeballBossBecomeAlert", "Halloween.EyeballBossBecomeEnraged",
	"Halloween.EyeballBossBigLaugh", "Halloween.EyeballBossCalmDown", "Halloween.EyeballBossDie",
	"Halloween.EyeballBossEscapeImminent", "Halloween.EyeballBossEscapeSoon", "Halloween.EyeballBossEscaped",
	"Halloween.EyeballBossIdle", "Halloween.EyeballBossLaugh", "Halloween.EyeballBossRage",
	"Halloween.EyeballBossStunRecover", "Halloween.EyeballBossStunned", "Halloween.EyeballBossTeleport",
	"Halloween.TeleportVortex.EyeballMovedVortex", "Halloween.TeleportVortex.EyeballDiedVortex",
	"Halloween.MerasmusAppears", "Halloween.MerasmusBanish", "Halloween.MerasmusBombTaunt",
	"Halloween.MerasmusBossSpawn", "Halloween.MerasmusCastFireSpell", "Halloween.MerasmusCastJarateSpell",
	"Halloween.MerasmusCastJarateSpellRare", "Halloween.MerasmusCastBleedingSpell", "Halloween.MerasmusDepart",
	"Halloween.MerasmusDepartRare", "Halloween.MerasmusDiscovered", "Halloween.MerasmusGrenadeThrow",
	"Halloween.MerasmusGrenadeThrowRare", "Halloween.MerasmusHidden", "Halloween.MerasmusHiddenRare",
	"Halloween.MerasmusHitByBomb", "Halloween.MerasmusHitByBombRare", "Halloween.MerasmusInitiateHiding",
	"Halloween.MerasmusLaunchSpell", "Halloween.MerasmusLoop", "Halloween.MerasmusStaffAttack",
	"Halloween.MerasmusStaffAttackRare", "Halloween.MerasmusTauntFakeProp", "Halloween.Merasmus_Death",
	"Halloween.Merasmus_Float", "Halloween.Merasmus_Hiding_Explode", "Halloween.Merasmus_Spell",
	"Halloween.Merasmus_Stun", "Halloween.Merasmus_TP_In", "Halloween.Merasmus_TP_Out",
	"Halloween.skeleton_laugh_giant", "Halloween.skeleton_break", BOSS_ARRIVE_SOUND, BOSS_VANISH_SOUND
};

// TF2's own lifetimes: set while a boss comes so ours ends it first, put back at map end.
static const char g_sBossLifetimeCvars[BOSS_LIFETIME_CVARS][] = { "tf_eyeball_boss_lifetime", "tf_eyeball_boss_lifetime_spell", "tf_merasmus_lifetime" };
static char g_sBossLifetimeSaved[BOSS_LIFETIME_CVARS][16];
static bool g_bBossLifetimeSaved;

static int g_iBossSpawnerRef = INVALID_ENT_REFERENCE;
static float g_fBossKingUntil; // 0 when no Skeleton King is being raised
static float g_vBossKingPos[3];
static int g_iBossKingHealth;

void Boss_Precache()
{
	for (int i = 0; i < sizeof(g_sBossModels); i++)
	{
		PrecacheModel(g_sBossModels[i], true);
	}
	for (int i = 0; i < sizeof(g_sBossSounds); i++)
	{
		PrecacheScriptSound(g_sBossSounds[i]);
	}
	Titan_PrecacheParticle(BOSS_VANISH_PARTICLE);
}

/** Brings a boss of `type` in now. False when there is no spot or no room for it. */
bool Boss_Start(int type)
{
	float pos[3];
	if (type < 0 || type >= BOSS_TYPES || !Titan_CanSpawnEntity() || !Boss_FindSpot(type, pos))
	{
		return false;
	}
	float x1000 = Scale_X1000() ? g_cvBossesX1000.FloatValue : 1.0;
	int health = Boss_Health(type, Scale_Defenders(), g_cvBossesHealth.FloatValue, x1000);
	int lifetime = g_cvBossesSeconds.IntValue + BOSS_GRACE_SECONDS;
	Boss_SetLifetimes(lifetime);
	if (type == BOSS_SKELETON_KING)
	{
		return Boss_RaiseKing(pos, health, lifetime);
	}
	int boss = CreateEntityByName(g_sBossClasses[type]);
	if (boss == -1)
	{
		return false;
	}
	if (type == BOSS_MONOCULUS)
	{
		pos[2] += BOSS_EYE_LIFT;
		DispatchKeyValue(boss, "teamnum", "5");
	}
	TeleportEntity(boss, pos, NULL_VECTOR, NULL_VECTOR);
	if (!DispatchSpawn(boss))
	{
		AcceptEntityInput(boss, "Kill");
		return false;
	}
	if (type == BOSS_MONOCULUS)
	{
		SetEntProp(boss, Prop_Send, "m_iTeamNum", BOSS_HALLOWEEN_TEAM);
	}
	Boss_Arrive(boss, type, health);
	return true;
}

// TF2 has no entity for the Skeleton King alone: Helltower raises it with a skeleton spawner
// set to the king. The skeleton it raises is taken over in Boss_OnEntityCreated.
static bool Boss_RaiseKing(const float pos[3], int health, int lifetime)
{
	int spawner = CreateEntityByName("tf_zombie_spawner");
	if (spawner == -1)
	{
		return false;
	}
	char life[16];
	IntToString(lifetime, life, sizeof(life));
	DispatchKeyValue(spawner, "zombie_type", "1");
	DispatchKeyValue(spawner, "max_zombies", "1");
	DispatchKeyValue(spawner, "infinite_zombies", "0");
	DispatchKeyValue(spawner, "zombie_lifetime", life);
	TeleportEntity(spawner, pos, NULL_VECTOR, NULL_VECTOR);
	if (!DispatchSpawn(spawner))
	{
		AcceptEntityInput(spawner, "Kill");
		return false;
	}
	g_iBossSpawnerRef = EntIndexToEntRef(spawner);
	g_vBossKingPos[0] = pos[0];
	g_vBossKingPos[1] = pos[1];
	g_vBossKingPos[2] = pos[2];
	g_iBossKingHealth = health;
	g_fBossKingUntil = GetGameTime() + BOSS_KING_WAIT;
	AcceptEntityInput(spawner, "Enable");
	return true;
}

/** The Skeleton King is being raised right now. */
bool Boss_Raising()
{
	return g_fBossKingUntil > 0.0;
}

/** Gives up raising the Skeleton King when it took too long. True when it gave up. */
bool Boss_RaiseTimedOut(float now)
{
	if (g_fBossKingUntil <= 0.0 || now < g_fBossKingUntil)
	{
		return false;
	}
	Boss_StopRaising();
	return true;
}

/** Stops raising the Skeleton King and removes the spawner. */
void Boss_StopRaising()
{
	g_fBossKingUntil = 0.0;
	int spawner = EntRefToEntIndex(g_iBossSpawnerRef);
	g_iBossSpawnerRef = INVALID_ENT_REFERENCE;
	if (spawner != INVALID_ENT_REFERENCE)
	{
		AcceptEntityInput(spawner, "Kill");
	}
}

void Boss_OnEntityCreated(int entity, const char[] classname)
{
	if (g_fBossKingUntil > 0.0 && entity > MaxClients && StrEqual(classname, "tf_zombie"))
	{
		// Its place is set once it is spawned: look on the next frame.
		RequestFrame(Frame_BossKingRose, EntIndexToEntRef(entity));
	}
}

public void Frame_BossKingRose(any ref)
{
	int zombie = EntRefToEntIndex(ref);
	if (zombie == INVALID_ENT_REFERENCE || g_fBossKingUntil <= 0.0 || g_bBossUp)
	{
		return;
	}
	float pos[3];
	GetEntPropVector(zombie, Prop_Send, "m_vecOrigin", pos);
	if (GetVectorDistance(pos, g_vBossKingPos) > BOSS_KING_RANGE)
	{
		return;
	}
	int health = g_iBossKingHealth;
	Boss_StopRaising();
	// On BLU it hunts the defenders only, like the robots.
	SetEntProp(zombie, Prop_Send, "m_iTeamNum", view_as<int>(TFTeam_Blue));
	Boss_Arrive(zombie, BOSS_SKELETON_KING, health);
}

/**
 * A spawn spot: where a robot out of its spawn stands, the one at the best distance from the
 * defenders (Renown's score), else the bomb, else a BLU spawn point.
 */
static bool Boss_FindSpot(int type, float spot[3])
{
	bool found = false;
	float best = 0.0;
	int samples = 0;
	float pos[3];
	for (int client = 1; client <= MaxClients && samples < BOSS_SPOT_SAMPLES; client++)
	{
		if (!IsClientInGame(client) || !IsPlayerAlive(client) || GetClientTeam(client) != view_as<int>(TFTeam_Blue)
			|| TF2_IsPlayerInCondition(client, TFCond_UberchargedHidden) || !(GetEntityFlags(client) & FL_ONGROUND))
		{
			continue;
		}
		GetClientAbsOrigin(client, pos);
		if (!Boss_RoomAt(type, pos))
		{
			continue;
		}
		samples++;
		float score = Boss_SpotScoreAt(pos);
		if (!found || score < best)
		{
			found = true;
			best = score;
			spot[0] = pos[0];
			spot[1] = pos[1];
			spot[2] = pos[2];
		}
	}
	if (found)
	{
		return true;
	}
	int flag = FindEntityByClassname(-1, "item_teamflag");
	if (flag != -1)
	{
		GetEntPropVector(flag, Prop_Data, "m_vecAbsOrigin", spot);
		return true;
	}
	int point = -1;
	while ((point = FindEntityByClassname(point, "info_player_teamspawn")) != -1)
	{
		if (GetEntProp(point, Prop_Send, "m_iTeamNum") == view_as<int>(TFTeam_Blue) && GetEntProp(point, Prop_Data, "m_bDisabled") == 0)
		{
			GetEntPropVector(point, Prop_Data, "m_vecAbsOrigin", spot);
			return true;
		}
	}
	return false;
}

static float Boss_SpotScoreAt(const float pos[3])
{
	bool any = false;
	float nearest = 0.0;
	float other[3];
	for (int client = 1; client <= MaxClients; client++)
	{
		if (!IsClientInGame(client) || !IsPlayerAlive(client) || GetClientTeam(client) != view_as<int>(TFTeam_Red))
		{
			continue;
		}
		GetClientAbsOrigin(client, other);
		float distance = GetVectorDistance(pos, other);
		if (!any || distance < nearest)
		{
			any = true;
			nearest = distance;
		}
	}
	return Boss_SpotScore(nearest, any);
}

/** Room for the boss's body at `pos` (players do not count: they move). */
static bool Boss_RoomAt(int type, const float pos[3])
{
	float mins[3] = { -40.0, -40.0, 0.0 };
	float maxs[3] = { 40.0, 40.0, 120.0 };
	if (type == BOSS_MERASMUS)
	{
		maxs[2] = 180.0;
	}
	float start[3];
	start[0] = pos[0];
	start[1] = pos[1];
	start[2] = pos[2] + 8.0;
	TR_TraceHullFilter(start, start, mins, maxs, MASK_PLAYERSOLID, Boss_TraceSkipPlayers);
	return !TR_StartSolid() && !TR_DidHit();
}

public bool Boss_TraceSkipPlayers(int entity, int contentsMask)
{
	return entity > MaxClients;
}

static void Boss_SetLifetimes(int seconds)
{
	for (int i = 0; i < BOSS_LIFETIME_CVARS; i++)
	{
		ConVar cv = FindConVar(g_sBossLifetimeCvars[i]);
		if (cv == null)
		{
			continue;
		}
		if (!g_bBossLifetimeSaved)
		{
			cv.GetString(g_sBossLifetimeSaved[i], sizeof(g_sBossLifetimeSaved[]));
		}
		cv.IntValue = seconds;
	}
	g_bBossLifetimeSaved = true;
}

/** Puts TF2's boss lifetimes back as they were before the first boss. */
void Boss_RestoreLifetimes()
{
	if (!g_bBossLifetimeSaved)
	{
		return;
	}
	g_bBossLifetimeSaved = false;
	for (int i = 0; i < BOSS_LIFETIME_CVARS; i++)
	{
		ConVar cv = FindConVar(g_sBossLifetimeCvars[i]);
		if (cv != null && g_sBossLifetimeSaved[i][0] != '\0')
		{
			cv.SetString(g_sBossLifetimeSaved[i]);
		}
	}
}
