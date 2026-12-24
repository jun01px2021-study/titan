// titan-consumables: the powers of a player boss (#1229), one per boss on the
// action key (playerboss.sp). A legend's power is the player version of its own
// signature move. Every hit goes through SDKHooks_TakeDamage with the boss as
// the attacker, so the plugins that pay for damage see the boss and pay nothing.

#define PLAYERBOSS_LEAP_RANGE 220.0
#define PLAYERBOSS_LEAP_DAMAGE 50.0
#define PLAYERBOSS_BANNER_RANGE 450.0
#define PLAYERBOSS_BOOM "weapons/explode3.wav"
#define PLAYERBOSS_FIRE "misc/halloween/spell_fireball_cast.wav"
#define PLAYERBOSS_JUMP "misc/halloween/spell_blast_jump.wav"
#define PLAYERBOSS_HIDE "misc/halloween/spell_stealth.wav"
#define PLAYERBOSS_BUFF "misc/halloween/spell_overheal.wav"

enum PlayerBossPower
{
	PlayerBossPower_Shockwave = 0,
	PlayerBossPower_Boo,
	PlayerBossPower_FireRing,
	PlayerBossPower_Leap,
	PlayerBossPower_Banner,
	PlayerBossPower_MiniCrits,
	PlayerBossPower_Crits,
	PlayerBossPower_Cloak,
	PlayerBossPower_Brawl
};

static const char s_sPowerName[][] =
{
	"Shockwave", "Boo!", "Ring of Fire", "Leap", "War Banner", "Mini-Crits", "Crits", "Cloak", "Brawl"
};
static const float s_flPowerCooldown[] = { 15.0, 20.0, 18.0, 8.0, 25.0, 20.0, 25.0, 20.0, 18.0 };
static const char s_sPowerSound[][] =
{
	PLAYERBOSS_BOOM, "", PLAYERBOSS_FIRE, PLAYERBOSS_JUMP, PLAYERBOSS_BUFF, PLAYERBOSS_BUFF, PLAYERBOSS_BUFF, PLAYERBOSS_HIDE,
	PLAYERBOSS_BUFF
};

static float s_flPowerReady;  // engine time the power can be used again
static bool s_bPowerTold;     // the "is ready" hint was shown
static float s_flLeapAt;      // engine time of the jump, 0 = not in the air

void PlayerBossPower_Precache()
{
	PrecacheSound(PLAYERBOSS_BOOM);
	PrecacheSound(PLAYERBOSS_FIRE);
	PrecacheSound(PLAYERBOSS_JUMP);
	PrecacheSound(PLAYERBOSS_HIDE);
	PrecacheSound(PLAYERBOSS_BUFF);
}

/** The player version of a legend's own power. */
PlayerBossPower PlayerBossPower_Of(TitanLegendsPower power)
{
	switch (power)
	{
		case TitanLegendsPower_RocketJump: return PlayerBossPower_Leap;
		case TitanLegendsPower_Larper: return PlayerBossPower_Banner;
		case TitanLegendsPower_ArrowVolley: return PlayerBossPower_MiniCrits;
		case TitanLegendsPower_RevengeCrits, TitanLegendsPower_Kritzkrieg: return PlayerBossPower_Crits;
		case TitanLegendsPower_Cloak: return PlayerBossPower_Cloak;
		case TitanLegendsPower_Brawl: return PlayerBossPower_Brawl;
		case TitanLegendsPower_Mimic: return PlayerBossPower_FireRing;
	}
	return PlayerBossPower_Shockwave; // a sentry nest needs an Engineer bot, and a new power has no player version yet
}

void PlayerBossPower_Name(PlayerBossPower power, char[] buffer, int maxlen)
{
	strcopy(buffer, maxlen, s_sPowerName[view_as<int>(power)]);
}

/** A new boss, or no boss: ready at once, nobody in the air. */
void PlayerBossPower_Reset()
{
	s_flPowerReady = 0.0;
	s_bPowerTold = false;
	s_flLeapAt = 0.0;
}

/** The conditions a power may have left on the player. */
void PlayerBossPower_Clear(int client)
{
	TF2_RemoveCondition(client, TFCond_Buffed);
	TF2_RemoveCondition(client, TFCond_DefenseBuffed);
	TF2_RemoveCondition(client, TFCond_Kritzkrieged);
	TF2_RemoveCondition(client, TFCond_Stealthed);
	TF2_RemoveCondition(client, TFCond_SpeedBuffAlly);
}

/** The action key. */
void PlayerBossPower_Use(int client, PlayerBossPower power)
{
	float now = GetEngineTime();
	if (now < s_flPowerReady)
	{
		int left = RoundToCeil(s_flPowerReady - now);
		Titan_PrintHint(client, "%s is ready in %d second%s.", s_sPowerName[view_as<int>(power)], left, left == 1 ? "" : "s");
		return;
	}
	if (TF2_IsPlayerInCondition(client, TFCond_Taunting) || TF2_IsPlayerInCondition(client, TFCond_Dazed))
	{
		return; // tried too early: no cooldown
	}
	s_flPowerReady = now + s_flPowerCooldown[view_as<int>(power)];
	s_bPowerTold = false;
	switch (power)
	{
		case PlayerBossPower_Shockwave: PowerBoss_Blast(client, 350.0, 30.0, 420.0, "ExplosionCore_MidAir");
		case PlayerBossPower_Boo: PowerBoss_Boo(client);
		case PlayerBossPower_FireRing: PowerBoss_FireRing(client);
		case PlayerBossPower_Leap: PowerBoss_Leap(client, now);
		case PlayerBossPower_Banner: PowerBoss_Banner(client);
		case PlayerBossPower_MiniCrits: TF2_AddCondition(client, TFCond_Buffed, 8.0, client);
		case PlayerBossPower_Crits: TF2_AddCondition(client, TFCond_Kritzkrieged, 5.0, client);
		case PlayerBossPower_Cloak: TF2_AddCondition(client, TFCond_Stealthed, 4.0, client);
		case PlayerBossPower_Brawl:
		{
			TF2_AddCondition(client, TFCond_SpeedBuffAlly, 5.0, client);
			TF2_AddCondition(client, TFCond_DefenseBuffed, 5.0, client);
		}
	}
	if (s_sPowerSound[view_as<int>(power)][0] != '\0')
	{
		EmitSoundToAll(s_sPowerSound[view_as<int>(power)], client);
	}
}

/** Every PLAYERBOSS_TICK while there is a boss: the landing of a leap and the ready hint. */
void PlayerBossPower_Tick(int client, PlayerBossPower power)
{
	float now = GetEngineTime();
	if (s_flLeapAt != 0.0 && now - s_flLeapAt > 0.4 && (GetEntityFlags(client) & FL_ONGROUND))
	{
		s_flLeapAt = 0.0;
		PowerBoss_Blast(client, PLAYERBOSS_LEAP_RANGE, PLAYERBOSS_LEAP_DAMAGE, 300.0, "ExplosionCore_MidAir");
		EmitSoundToAll(PLAYERBOSS_BOOM, client);
	}
	if (!s_bPowerTold && now >= s_flPowerReady)
	{
		s_bPowerTold = true;
		Titan_PrintHint(client, "%s is ready. Press your action key (H).", s_sPowerName[view_as<int>(power)]);
	}
}

/** A living enemy in range that the boss can see and hurt. */
static bool PowerBoss_Reaches(int client, int victim, float range)
{
	if (victim == client || !IsClientInGame(victim) || !IsPlayerAlive(victim) || GetClientTeam(victim) == GetClientTeam(client)
		|| TF2_IsPlayerInCondition(victim, TFCond_Ubercharged) || TF2_IsPlayerInCondition(victim, TFCond_Bonked))
	{
		return false;
	}
	float eyes[3], target[3];
	GetClientEyePosition(client, eyes);
	GetClientEyePosition(victim, target);
	if (GetVectorDistance(eyes, target) > range)
	{
		return false;
	}
	TR_TraceRayFilter(eyes, target, MASK_SOLID, RayType_EndPoint, Giant_TraceWorld, client);
	return !TR_DidHit();
}

static void PowerBoss_Push(int client, int victim, float away, float up)
{
	float from[3], to[3], push[3];
	GetClientAbsOrigin(client, from);
	GetClientAbsOrigin(victim, to);
	MakeVectorFromPoints(from, to, push);
	push[2] = 0.0;
	NormalizeVector(push, push);
	ScaleVector(push, away);
	push[2] = up;
	SetEntPropEnt(victim, Prop_Send, "m_hGroundEntity", -1);
	TeleportEntity(victim, NULL_VECTOR, NULL_VECTOR, push);
}

/** Damage and a push for every enemy around. */
static void PowerBoss_Blast(int client, float range, float damage, float away, const char[] particle)
{
	float pos[3];
	GetClientAbsOrigin(client, pos);
	Cons_Particle(pos, particle, 3.0);
	for (int victim = 1; victim <= MaxClients; victim++)
	{
		if (PowerBoss_Reaches(client, victim, range))
		{
			PowerBoss_Push(client, victim, away, 300.0);
			SDKHooks_TakeDamage(victim, client, client, damage, DMG_BLAST);
		}
	}
}

/** The Horsemann's scare: enemies who see him run for three seconds. */
static void PowerBoss_Boo(int client)
{
	EmitGameSoundToAll("Halloween.HeadlessBossBoo", client);
	for (int victim = 1; victim <= MaxClients; victim++)
	{
		if (PowerBoss_Reaches(client, victim, 500.0))
		{
			TF2_StunPlayer(victim, 3.0, _, TF_STUNFLAGS_GHOSTSCARE, client);
		}
	}
}

static void PowerBoss_FireRing(int client)
{
	float pos[3];
	GetClientAbsOrigin(client, pos);
	Cons_Particle(pos, "heavy_ring_of_fire", 3.0);
	for (int victim = 1; victim <= MaxClients; victim++)
	{
		if (PowerBoss_Reaches(client, victim, 350.0))
		{
			PowerBoss_Push(client, victim, 150.0, 400.0);
			TF2_IgnitePlayer(victim, client, 6.0);
			SDKHooks_TakeDamage(victim, client, client, 40.0, DMG_BURN);
		}
	}
}

/** A jump the way the boss looks; the landing blast follows in PlayerBossPower_Tick. */
static void PowerBoss_Leap(int client, float now)
{
	float angles[3], velocity[3];
	GetClientEyeAngles(client, angles);
	angles[0] = 0.0;
	GetAngleVectors(angles, velocity, NULL_VECTOR, NULL_VECTOR);
	ScaleVector(velocity, 500.0);
	velocity[2] = 700.0;
	SetEntPropEnt(client, Prop_Send, "m_hGroundEntity", -1);
	TeleportEntity(client, NULL_VECTOR, NULL_VECTOR, velocity);
	s_flLeapAt = now;
}

/** The boss and the teammates around: mini-crits and less damage taken. */
static void PowerBoss_Banner(int client)
{
	float pos[3], other[3];
	GetClientAbsOrigin(client, pos);
	int team = GetClientTeam(client);
	for (int mate = 1; mate <= MaxClients; mate++)
	{
		if (!IsClientInGame(mate) || !IsPlayerAlive(mate) || GetClientTeam(mate) != team)
		{
			continue;
		}
		GetClientAbsOrigin(mate, other);
		if (GetVectorDistance(pos, other) <= PLAYERBOSS_BANNER_RANGE)
		{
			TF2_AddCondition(mate, TFCond_Buffed, 8.0, client);
			TF2_AddCondition(mate, TFCond_DefenseBuffed, 8.0, client);
		}
	}
}
