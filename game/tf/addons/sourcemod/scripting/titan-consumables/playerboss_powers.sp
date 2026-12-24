// titan-consumables: the powers of a player boss (#1229, #1904). A legend has the
// player version of its own signature move; the powers of the Horsemann and
// Merasmus are in playerboss_horsemann.sp and playerboss_merasmus.sp, and Saxton
// Hale has two of the powers here. Which button uses which power: playerboss_controls.sp. A boss is neutral, so a power
// hits both teams, and it never reaches into a spawn room. Every hit goes through
// SDKHooks_TakeDamage with the boss as the attacker, so the plugins that pay for
// damage see the boss and pay nothing.

#define PLAYERBOSS_LEAP_RANGE 220.0
#define PLAYERBOSS_LEAP_DAMAGE 50.0
#define PLAYERBOSS_BOOM "weapons/explode3.wav"
#define PLAYERBOSS_FIRE "misc/halloween/spell_fireball_cast.wav"
#define PLAYERBOSS_JUMP "misc/halloween/spell_blast_jump.wav"
#define PLAYERBOSS_HIDE "misc/halloween/spell_stealth.wav"
#define PLAYERBOSS_BUFF "misc/halloween/spell_overheal.wav"
#define PLAYERBOSS_BIG_HEALTH 1000 // more than any class has: a x10, x100 or x1000 server

static const char s_sPowerName[][] =
{
	"Shockwave", "Boo!", "Ring of Fire", "Leap", "War Banner", "Mini-Crits", "Crits", "Cloak", "Brawl",
	"Bomb", "Hellfire", "Bomb storm", "Teleport"
};
static const float s_flPowerCooldown[] = { 15.0, 15.0, 18.0, 8.0, 25.0, 20.0, 25.0, 20.0, 18.0, 2.5, 12.0, 30.0, 20.0 };
static const char s_sPowerSound[][] =
{
	PLAYERBOSS_BOOM, "", PLAYERBOSS_FIRE, PLAYERBOSS_JUMP, PLAYERBOSS_BUFF, PLAYERBOSS_BUFF, PLAYERBOSS_BUFF, PLAYERBOSS_HIDE,
	PLAYERBOSS_BUFF, "", "", "", ""
};

static float s_flPowerReady[PLAYERBOSS_POWERS]; // engine time each power can be used again
static float s_flLeapAt;                            // engine time of the jump, 0 = not in the air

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

/** Seconds until the power can be used again, 0 = now. */
int PlayerBossPower_Left(PlayerBossPower power)
{
	float left = s_flPowerReady[view_as<int>(power)] - GetEngineTime();
	return left > 0.0 ? RoundToCeil(left) : 0;
}

void PlayerBossPower_Wait(PlayerBossPower power, float seconds)
{
	s_flPowerReady[view_as<int>(power)] = GetEngineTime() + seconds;
}

/** A new boss, or no boss: every power ready at once, nobody in the air. */
void PlayerBossPower_Reset()
{
	for (int i = 0; i < PLAYERBOSS_POWERS; i++)
	{
		s_flPowerReady[i] = 0.0;
	}
	s_flLeapAt = 0.0;
	g_sPBossIcon[0] = '\0';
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

/** A button of the boss. */
void PlayerBossPower_Use(int client, PlayerBossPower power)
{
	int left = PlayerBossPower_Left(power);
	if (left > 0)
	{
		Titan_PrintHint(client, "%s is ready in %d second%s.", s_sPowerName[view_as<int>(power)], left, left == 1 ? "" : "s");
		return;
	}
	if (TF2_IsPlayerInCondition(client, TFCond_Taunting) || TF2_IsPlayerInCondition(client, TFCond_Dazed) || Merasmus_IsBusy())
	{
		return; // tried too early: no cooldown
	}
	if (power != PlayerBossPower_Teleport && Warp_InSpawnRoom(client))
	{
		Titan_PrintHint(client, "Leave the spawn room first.");
		return;
	}
	PlayerBossPower_Wait(power, s_flPowerCooldown[view_as<int>(power)]);
	float pos[3];
	GetClientAbsOrigin(client, pos);
	switch (power)
	{
		case PlayerBossPower_Shockwave: PowerBoss_Blast(client, 350.0, 30.0, 420.0);
		case PlayerBossPower_Boo: PlayerHorse_Boo(client);
		case PlayerBossPower_FireRing:
		{
			Cons_Particle(pos, "heavy_ring_of_fire", 3.0);
			PlayerBoss_Burst(client, client, pos, 350.0, 50.0, DMG_BURN, 150.0, 400.0, 6.0, "");
		}
		case PlayerBossPower_Leap: PowerBoss_Leap(client);
		case PlayerBossPower_Banner:
		{
			TF2_AddCondition(client, TFCond_Buffed, 8.0, client); // for the boss alone: nobody is on its side
			TF2_AddCondition(client, TFCond_DefenseBuffed, 8.0, client);
		}
		case PlayerBossPower_MiniCrits: TF2_AddCondition(client, TFCond_Buffed, 8.0, client);
		case PlayerBossPower_Crits: TF2_AddCondition(client, TFCond_Kritzkrieged, 5.0, client);
		case PlayerBossPower_Cloak: TF2_AddCondition(client, TFCond_Stealthed, 4.0, client);
		case PlayerBossPower_Brawl:
		{
			TF2_AddCondition(client, TFCond_SpeedBuffAlly, 5.0, client);
			TF2_AddCondition(client, TFCond_DefenseBuffed, 5.0, client);
		}
		case PlayerBossPower_Bomb: Merasmus_Throw(client);
		case PlayerBossPower_Hellfire: Merasmus_Hellfire(client);
		case PlayerBossPower_BombStorm: Merasmus_Storm(client);
		case PlayerBossPower_Teleport: Merasmus_Teleport(client);
	}
	if (s_sPowerSound[view_as<int>(power)][0] != '\0')
	{
		EmitSoundToAll(s_sPowerSound[view_as<int>(power)], client);
	}
}

/** Every PLAYERBOSS_TICK while there is a boss: the landing of a leap. */
void PlayerBossPower_Tick(int client)
{
	if (s_flLeapAt != 0.0 && GetEngineTime() - s_flLeapAt > 0.4 && (GetEntityFlags(client) & FL_ONGROUND))
	{
		s_flLeapAt = 0.0;
		EmitSoundToAll(PLAYERBOSS_BOOM, client);
		PowerBoss_Blast(client, PLAYERBOSS_LEAP_RANGE, PLAYERBOSS_LEAP_DAMAGE, 300.0);
	}
}

static void PowerBoss_Blast(int client, float range, float damage, float away)
{
	float pos[3];
	GetClientAbsOrigin(client, pos);
	Cons_Particle(pos, "ExplosionCore_MidAir", 3.0);
	PlayerBoss_Burst(client, client, pos, range, damage, DMG_BLAST, away, 300.0, 0.0, "");
}

/** A jump the way the boss looks; the landing blast follows in PlayerBossPower_Tick. */
static void PowerBoss_Leap(int client)
{
	float angles[3], velocity[3];
	GetClientEyeAngles(client, angles);
	angles[0] = 0.0;
	GetAngleVectors(angles, velocity, NULL_VECTOR, NULL_VECTOR);
	ScaleVector(velocity, 500.0);
	velocity[2] = 700.0;
	SetEntPropEnt(client, Prop_Send, "m_hGroundEntity", -1);
	TeleportEntity(client, NULL_VECTOR, NULL_VECTOR, velocity);
	s_flLeapAt = GetEngineTime();
}

/* ---------------------------------- hits ---------------------------------- */

/** A living player of either team within `range` of `from`, in its line of sight and outside the spawn rooms. */
bool PlayerBoss_Reaches(int client, int victim, const float from[3], float range, float &distance)
{
	if (victim == client || !IsClientInGame(victim) || !IsPlayerAlive(victim) || GetClientTeam(victim) < 2
		|| ShowGuard_Side(victim) != -1 // two players in a Showdown fight alone
		|| TF2_IsPlayerInCondition(victim, TFCond_Ubercharged) || TF2_IsPlayerInCondition(victim, TFCond_Bonked))
	{
		return false;
	}
	float eyes[3], start[3];
	GetClientEyePosition(victim, eyes);
	start = from;
	start[2] += 40.0; // `from` may lie on the floor
	distance = GetVectorDistance(start, eyes);
	if (distance > range)
	{
		return false;
	}
	TR_TraceRayFilter(start, eyes, MASK_SOLID, RayType_EndPoint, Giant_TraceWorld, client);
	return !TR_DidHit() && !Warp_InSpawnRoom(victim);
}

/** Away from `from` and up. */
void PlayerBoss_Push(const float from[3], int victim, float away, float up)
{
	float to[3], push[3];
	GetClientAbsOrigin(victim, to);
	MakeVectorFromPoints(from, to, push);
	push[2] = 0.0;
	NormalizeVector(push, push);
	ScaleVector(push, away);
	push[2] = up;
	SetEntPropEnt(victim, Prop_Send, "m_hGroundEntity", -1);
	TeleportEntity(victim, NULL_VECTOR, NULL_VECTOR, push);
}

/**
 * One hit through the damage hooks (the last `false`): titan-legends keeps the
 * rules of a neutral player there. `own` is the victim's full health; on a
 * server that multiplies health the hit grows with it.
 */
static void PlayerBoss_Hit(int client, int inflictor, int victim, int own, float damage, int type)
{
	if (own > PLAYERBOSS_BIG_HEALTH)
	{
		damage *= float(own) / 200.0;
	}
	SDKHooks_TakeDamage(victim, inflictor, client, damage, type, -1, NULL_VECTOR, NULL_VECTOR, false);
}

/**
 * Everyone and every building within `range` of `from` takes `damage`, half of
 * it at the edge. Players are also pushed, and burn for `burn` seconds. `icon`
 * is the kill icon, "" = the weapon's own.
 */
void PlayerBoss_Burst(int client, int inflictor, const float from[3], float range, float damage, int type, float away, float up,
	float burn, const char[] icon)
{
	float distance;
	strcopy(g_sPBossIcon, sizeof(g_sPBossIcon), icon);
	for (int victim = 1; victim <= MaxClients && PlayerBoss_IsOn(client); victim++)
	{
		if (!PlayerBoss_Reaches(client, victim, from, range, distance))
		{
			continue;
		}
		PlayerBoss_Push(from, victim, away, up);
		if (burn > 0.0)
		{
			TF2_IgnitePlayer(victim, client, burn);
		}
		PlayerBoss_Hit(client, inflictor, victim, Colossus_OwnMax(victim), damage * (1.0 - 0.5 * distance / range), type);
	}
	int building = -1;
	while (PlayerBoss_IsOn(client) && (building = FindEntityByClassname(building, "obj_*")) != -1)
	{
		if (PlayerBoss_ReachesBuilding(client, building, from, range, distance))
		{
			PlayerBoss_Hit(client, inflictor, building, GetEntProp(building, Prop_Send, "m_iMaxHealth"),
				damage * (1.0 - 0.5 * distance / range), type);
		}
	}
	g_sPBossIcon[0] = '\0';
}

/** A placed building within `range` of `from` and in its line of sight (no Sapper, none that is carried). */
static bool PlayerBoss_ReachesBuilding(int client, int building, const float from[3], float range, float &distance)
{
	char classname[32];
	GetEntityClassname(building, classname, sizeof(classname));
	if (StrEqual(classname, "obj_attachment_sapper") || GetEntProp(building, Prop_Send, "m_bCarried") != 0
		|| GetEntProp(building, Prop_Send, "m_bPlacing") != 0)
	{
		return false;
	}
	float center[3], start[3];
	GetEntPropVector(building, Prop_Data, "m_vecAbsOrigin", center);
	center[2] += 30.0;
	start = from;
	start[2] += 40.0;
	distance = GetVectorDistance(start, center);
	if (distance > range)
	{
		return false;
	}
	TR_TraceRayFilter(start, center, MASK_SOLID, RayType_EndPoint, Giant_TraceWorld, client);
	return !TR_DidHit() || TR_GetEntityIndex() == building;
}

/** Everyone within `radius` feels it, less with the distance; not the boss. */
void PlayerBoss_Shake(int client, float radius, float strength, float seconds)
{
	float pos[3], other[3];
	GetClientAbsOrigin(client, pos);
	for (int i = 1; i <= MaxClients; i++)
	{
		if (i == client || !Cons_IsHuman(i) || !IsPlayerAlive(i) || !(GetEntityFlags(i) & FL_ONGROUND))
		{
			continue;
		}
		GetClientAbsOrigin(i, other);
		float distance = GetVectorDistance(pos, other);
		if (distance < radius)
		{
			Titan_ScreenShake(i, strength * (1.0 - distance / radius), seconds, 5.0);
		}
	}
}
