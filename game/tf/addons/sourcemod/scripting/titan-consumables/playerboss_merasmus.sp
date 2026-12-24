// titan-consumables: "Be the Merasmus" (#1904): what the wizard of Ghost Fort
// does, for a player: a staff that throws people back (PlayerBoss_OnPlayerHurt),
// thrown bombs, Hellfire that throws everyone near him up and burns them, a storm
// of bombs around him, and a teleport to another part of the map. Models,
// animations, sounds and particles are TF2's own. One timer runs all of it while
// he is out: the bombs he dropped, and the second half of a spell whose
// animation comes first.

#define PWIZARD_BOMB "models/props_lakeside_event/bomb_temp.mdl"
#define PWIZARD_BOMBS 32
#define PWIZARD_TICK 0.1
#define PWIZARD_FUSE 2.0
#define PWIZARD_TOUCH 60.0        // a bomb this near to a player bursts at once
#define PWIZARD_BOMB_RANGE 250.0
#define PWIZARD_BOMB_DAMAGE 60.0
#define PWIZARD_THROW_GESTURE 1278 // ACT_MP_ATTACK_STAND_ITEM1
#define PWIZARD_FIRE_RANGE 450.0
#define PWIZARD_FIRE_DAMAGE 35.0
#define PWIZARD_STORM 5.0
#define PWIZARD_STORM_EVERY 0.5
#define PWIZARD_SPOTS 8

static int s_iWizardBomb[PWIZARD_BOMBS] = { INVALID_ENT_REFERENCE, ... };
static float s_flWizardBombAt[PWIZARD_BOMBS];
static int s_iWizardGlow = INVALID_ENT_REFERENCE;
// Engine times of what comes next, 0 = nothing.
static float s_flWizardThrow;
static float s_flWizardFire;
static float s_flWizardMove;
static float s_flWizardStormEnd;
static float s_flWizardStormNext;
static float s_flWizardBusy;
static float s_flWizardStormYaw;

static const char s_sWizardSounds[][] =
{
	"Halloween.MerasmusAppears", "Halloween.MerasmusBossSpawn", "Halloween.MerasmusBanish", "Halloween.MerasmusCastFireSpell",
	"Halloween.MerasmusGrenadeThrow", "Halloween.MerasmusLaunchSpell", "Halloween.MerasmusStaffAttack",
	"Halloween.MerasmusDepart", "Halloween.Merasmus_Spell", "Halloween.Merasmus_TP_In", "Halloween.Merasmus_TP_Out",
	"Halloween.Merasmus_Death", "Halloween.HeadlessBossAxeHitFlesh"
};

void Merasmus_Precache()
{
	PrecacheModel(PLAYERBOSS_MERASMUS_MODEL);
	PrecacheModel(PWIZARD_BOMB);
	for (int i = 0; i < sizeof(s_sWizardSounds); i++)
	{
		PrecacheScriptSound(s_sWizardSounds[i]);
	}
}

void Merasmus_Begin(int client)
{
	float pos[3];
	GetClientAbsOrigin(client, pos);
	Merasmus_Forget();
	Cons_Particle(pos, "merasmus_spawn", 5.0);
	EmitGameSoundToAll("Halloween.MerasmusBossSpawn");
	EmitGameSoundToAll("Halloween.MerasmusAppears");
	int glow = Titan_AttachParticle(client, "merasmus_ambient_body");
	s_iWizardGlow = glow == -1 ? INVALID_ENT_REFERENCE : EntIndexToEntRef(glow);
	CreateTimer(PWIZARD_TICK, Timer_Merasmus, g_iPBossUser, TIMER_REPEAT | TIMER_FLAG_NO_MAPCHANGE);
}

/** Every way out: nothing of him stays. `alive`: the player lives on, so he only disappears. */
void Merasmus_End(int client, bool alive)
{
	int glow = EntRefToEntIndex(s_iWizardGlow);
	if (glow > MaxClients && IsValidEntity(glow))
	{
		RemoveEntity(glow);
	}
	for (int i = 0; i < PWIZARD_BOMBS; i++)
	{
		int bomb = EntRefToEntIndex(s_iWizardBomb[i]);
		if (bomb > MaxClients && IsValidEntity(bomb))
		{
			RemoveEntity(bomb);
		}
	}
	Merasmus_Forget();
	if (client != 0 && alive)
	{
		float pos[3];
		GetClientAbsOrigin(client, pos);
		Cons_Particle(pos, "merasmus_tp", 3.0);
		EmitGameSoundToAll("Halloween.MerasmusDepart");
	}
}

void Merasmus_Died(const float pos[3])
{
	Cons_Particle(pos, "merasmus_spawn", 5.0);
	EmitGameSoundToAll("Halloween.Merasmus_Death");
	EmitGameSoundToAll("Halloween.MerasmusBanish");
}

static void Merasmus_Forget()
{
	for (int i = 0; i < PWIZARD_BOMBS; i++)
	{
		s_iWizardBomb[i] = INVALID_ENT_REFERENCE;
	}
	s_iWizardGlow = INVALID_ENT_REFERENCE;
	s_flWizardThrow = 0.0;
	s_flWizardFire = 0.0;
	s_flWizardMove = 0.0;
	s_flWizardStormEnd = 0.0;
	s_flWizardBusy = 0.0;
}

/** In the middle of a spell: the next one waits. */
bool Merasmus_IsBusy()
{
	return GetEngineTime() < s_flWizardBusy;
}

void Merasmus_OnSwing(int client)
{
	if (GetURandomInt() % 3 == 0)
	{
		EmitGameSoundToAll("Halloween.MerasmusStaffAttack", client);
	}
}

/* --------------------------------- spells --------------------------------- */

void Merasmus_Throw(int client)
{
	PlayerBoss_Gesture(client, PWIZARD_THROW_GESTURE);
	if (GetURandomInt() % 3 == 0)
	{
		EmitGameSoundToAll("Halloween.MerasmusGrenadeThrow", client);
	}
	s_flWizardThrow = GetEngineTime() + 0.25;
}

/** The fire comes 1.3 seconds into the animation. */
void Merasmus_Hellfire(int client)
{
	PlayerBoss_Animate(client, "zap_attack");
	EmitGameSoundToAll("Halloween.MerasmusCastFireSpell", client);
	s_flWizardFire = GetEngineTime() + 1.3;
	s_flWizardBusy = s_flWizardFire + 0.2;
}

void Merasmus_Storm(int client)
{
	PlayerBoss_Animate(client, "bomb_attack");
	EmitGameSoundToAll("Halloween.MerasmusLaunchSpell", client);
	Titan_AttachParticle(client, "merasmus_book_attack", PWIZARD_STORM, "effect_hand_R");
	s_flWizardStormNext = GetEngineTime() + 0.6;
	s_flWizardStormEnd = s_flWizardStormNext + PWIZARD_STORM;
	s_flWizardBusy = s_flWizardStormEnd;
}

/** Out here, in at a random place one second later. */
void Merasmus_Teleport(int client)
{
	float pos[3];
	GetClientAbsOrigin(client, pos);
	PlayerBoss_Animate(client, "teleport_out");
	Cons_Particle(pos, "merasmus_tp", 3.0);
	EmitGameSoundToAll("Halloween.Merasmus_TP_Out", client);
	s_flWizardMove = GetEngineTime() + 1.0;
	s_flWizardBusy = s_flWizardMove + 0.5;
}

public Action Timer_Merasmus(Handle timer, int userid)
{
	int client = g_iPBossClient;
	if (userid != g_iPBossUser || g_iPBossRow != PLAYERBOSS_MERASMUS || !PlayerBoss_IsOn(client) || !IsPlayerAlive(client))
	{
		return Plugin_Stop;
	}
	float now = GetEngineTime();
	if (Merasmus_IsDue(s_flWizardThrow, now))
	{
		Merasmus_ThrowNow(client);
	}
	if (s_flWizardStormEnd != 0.0 && now >= s_flWizardStormNext)
	{
		Merasmus_StormWave(client, now);
	}
	if (Merasmus_IsDue(s_flWizardMove, now))
	{
		Merasmus_Arrive(client);
	}
	if (Merasmus_IsDue(s_flWizardFire, now))
	{
		float pos[3];
		GetClientAbsOrigin(client, pos);
		Cons_Particle(pos, "heavy_ring_of_fire", 3.0);
		Cons_Particle(pos, "merasmus_shoot", 3.0);
		EmitGameSoundToAll("Halloween.Merasmus_Spell", client);
		PlayerBoss_Burst(client, client, pos, PWIZARD_FIRE_RANGE, PWIZARD_FIRE_DAMAGE, DMG_BURN, 120.0, 520.0, 6.0, "merasmus_zap");
	}
	Merasmus_RunBombs(client, now); // last: a kill may end the round and with it the boss
	return Plugin_Continue;
}

/** The time `at` has come: true once. */
static bool Merasmus_IsDue(float &at, float now)
{
	if (at == 0.0 || now < at)
	{
		return false;
	}
	at = 0.0;
	return true;
}

/* ---------------------------------- bombs --------------------------------- */

static void Merasmus_ThrowNow(int client)
{
	float eyes[3], angles[3], velocity[3], end[3];
	GetClientEyePosition(client, eyes);
	GetClientEyeAngles(client, angles);
	GetAngleVectors(angles, velocity, NULL_VECTOR, NULL_VECTOR);
	end = velocity;
	ScaleVector(end, 40.0);
	AddVectors(eyes, end, end);
	TR_TraceRayFilter(eyes, end, MASK_SOLID, RayType_EndPoint, Giant_TraceWorld, client);
	if (TR_DidHit())
	{
		end = eyes; // a wall right in front
	}
	ScaleVector(velocity, 1500.0);
	velocity[2] += 200.0;
	Cons_Particle(end, "merasmus_shoot", 2.0);
	Merasmus_DropBomb(client, end, velocity);
}

/** Four bombs, near and far by turns, each wave a bit further round. */
static void Merasmus_StormWave(int client, float now)
{
	if (now >= s_flWizardStormEnd)
	{
		s_flWizardStormEnd = 0.0;
		return;
	}
	s_flWizardStormNext = now + PWIZARD_STORM_EVERY;
	s_flWizardStormYaw += 35.0;
	float pos[3], angles[3], velocity[3];
	GetClientEyePosition(client, pos);
	for (int i = 0; i < 4; i++)
	{
		angles[1] = s_flWizardStormYaw + 90.0 * float(i);
		GetAngleVectors(angles, velocity, NULL_VECTOR, NULL_VECTOR);
		ScaleVector(velocity, i % 2 == 0 ? 300.0 : 600.0);
		velocity[2] = 500.0;
		Merasmus_DropBomb(client, pos, velocity);
	}
}

static void Merasmus_DropBomb(int client, const float pos[3], const float velocity[3])
{
	int free = -1;
	for (int i = 0; i < PWIZARD_BOMBS && free == -1; i++)
	{
		if (EntRefToEntIndex(s_iWizardBomb[i]) <= MaxClients)
		{
			free = i;
		}
	}
	int bomb = free == -1 || !Cons_HasRoom() ? -1 : CreateEntityByName("prop_physics_override");
	if (bomb == -1)
	{
		return;
	}
	DispatchKeyValue(bomb, "model", PWIZARD_BOMB);
	DispatchKeyValue(bomb, "spawnflags", "4"); // debris: it stops nobody
	DispatchKeyValueVector(bomb, "origin", pos);
	DispatchSpawn(bomb);
	SetEntProp(bomb, Prop_Data, "m_takedamage", 0);
	SetEntPropEnt(bomb, Prop_Send, "m_hOwnerEntity", client);
	TeleportEntity(bomb, pos, NULL_VECTOR, velocity);
	s_iWizardBomb[free] = EntIndexToEntRef(bomb);
	s_flWizardBombAt[free] = GetEngineTime() + PWIZARD_FUSE;
}

static void Merasmus_RunBombs(int client, float now)
{
	float pos[3];
	for (int i = 0; i < PWIZARD_BOMBS && PlayerBoss_IsOn(client); i++)
	{
		int bomb = EntRefToEntIndex(s_iWizardBomb[i]);
		if (bomb <= MaxClients || !IsValidEntity(bomb))
		{
			continue;
		}
		GetEntPropVector(bomb, Prop_Data, "m_vecAbsOrigin", pos);
		if (now < s_flWizardBombAt[i] && !Merasmus_Touches(client, pos))
		{
			continue;
		}
		s_iWizardBomb[i] = INVALID_ENT_REFERENCE;
		Cons_Particle(pos, "merasmus_dazed_explosion", 3.0);
		EmitSoundToAll(PLAYERBOSS_BOOM, bomb);
		PlayerBoss_Burst(client, bomb, pos, PWIZARD_BOMB_RANGE, PWIZARD_BOMB_DAMAGE, DMG_BLAST, 200.0, 250.0, 0.0, "merasmus_grenade");
		if (IsValidEntity(bomb))
		{
			RemoveEntity(bomb);
		}
	}
}

/** A living player other than him is right at `pos`. */
static bool Merasmus_Touches(int client, const float pos[3])
{
	float center[3];
	for (int i = 1; i <= MaxClients; i++)
	{
		if (i == client || !IsClientInGame(i) || !IsPlayerAlive(i))
		{
			continue;
		}
		GetClientAbsOrigin(i, center);
		center[2] += 40.0;
		if (GetVectorDistance(center, pos) < PWIZARD_TOUCH)
		{
			return true;
		}
	}
	return false;
}

/* -------------------------------- teleport -------------------------------- */

static void Merasmus_Arrive(int client)
{
	float to[3];
	if (!Merasmus_FindSpot(client, to))
	{
		PlayerBossPower_Wait(PlayerBossPower_Teleport, 5.0);
		Titan_PrintHint(client, "No free place found. Try again in 5 seconds.");
		return;
	}
	TeleportEntity(client, to, NULL_VECTOR, view_as<float>({ 0.0, 0.0, 0.0 }));
	PlayerBoss_Animate(client, "teleport_in");
	Cons_Particle(to, "merasmus_tp", 3.0);
	EmitGameSoundToAll("Halloween.Merasmus_TP_In", client);
}

/** The farthest of a few places of the shared spot finder where he fits (it keeps clear of spawn rooms and hurt triggers). */
static bool Merasmus_FindSpot(int client, float to[3])
{
	TitanSpotOptions opt;
	opt.Init();
	opt.count = PWIZARD_SPOTS;
	opt.minSpacing = 128.0;
	opt.remember = false;
	float spots[PWIZARD_SPOTS][3], from[3], at[3];
	TitanSpotSource sources[PWIZARD_SPOTS];
	int found = TitanSpots_Find(spots, sources, opt);
	float best = -1.0;
	char why[64];
	GetClientAbsOrigin(client, from);
	for (int i = 0; i < found; i++)
	{
		at = spots[i];
		at[2] += 4.0;
		float distance = GetVectorDistance(from, at);
		if (distance > best && Merasmus_Fits(client, at) && TitanSpots_PointOk(at, "player-boss", why, sizeof(why), false))
		{
			best = distance;
			to = at;
		}
	}
	return best >= 0.0;
}

public bool Merasmus_TraceOthers(int entity, int contentsMask, any data)
{
	return entity != data;
}

static bool Merasmus_Fits(int client, const float at[3])
{
	static const float mins[3] = { -24.0, -24.0, 0.0 };
	static const float maxs[3] = { 24.0, 24.0, 84.0 };
	TR_TraceHullFilter(at, at, mins, maxs, MASK_PLAYERSOLID, Merasmus_TraceOthers, client);
	return !TR_DidHit();
}
