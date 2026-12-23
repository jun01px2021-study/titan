// titan-mvm: Cursed traits of charged robots (#883, ported from Renown's chaos.inc, AGPL-3.0).
// A Cursed robot (charge.sp) is Australium and rolls two different traits of charge-pure.sp.
// Each is a stock TF2 condition or this file's damage rule; none needs tf2attributes.
//
// Volatile blows up a second after the robot dies, Sentry Buster style: titan_mvm_charge_volatile
// percent of its charged max health at the centre (so it matters at x1000), half at the edge,
// at most titan_mvm_charge_volatile_cap percent of a defender's max health. It hurts only the
// human defenders on RED, or on a normal server the players of both teams (charge-guest.sp; never the Civilian, the run Engineers or the fort of run*.sp).

#define TRAIT_PULSE_EVERY 15.0
#define TRAIT_PULSE_SECONDS 3.0
#define TRAIT_KRITZ_EVERY 10.0
#define TRAIT_KRITZ_SECONDS 4.0
#define TRAIT_HEX_SECONDS 5.0
#define TRAIT_FUSE_SECONDS 1.0
#define TRAIT_SOUND "misc/halloween/spell_lightning_ball_cast.wav"
#define TRAIT_FUSE_SOUND "mvm/sentrybuster/mvm_sentrybuster_spin.wav"
#define TRAIT_BLAST_SOUND "mvm/sentrybuster/mvm_sentrybuster_explode.wav"
#define TRAIT_BLAST_PARTICLE "fluidSmokeExpl_ring_mvm"

ConVar g_cvTrait;
ConVar g_cvTraitVolatile;
ConVar g_cvTraitVolatileCap;
ConVar g_cvTraitVolatileRadius;

static int g_iTraits[MAXPLAYERS + 1];
static float g_fTraitNextPulse[MAXPLAYERS + 1];
static float g_fTraitNextKritz[MAXPLAYERS + 1];

void Trait_Init()
{
	g_cvTrait = CreateConVar("titan_mvm_charge_chaos", "1", "Cursed robots (#883): a few charged robots are purple Cursed robots with two random traits (0 off: they are Australium)", _, true, 0.0, true, 1.0);
	g_cvTraitVolatile = CreateConVar("titan_mvm_charge_volatile", "25", "Volatile Cursed robots blow up for this percent of their max health at the centre, half at the edge", _, true, 1.0, true, 100.0);
	g_cvTraitVolatileCap = CreateConVar("titan_mvm_charge_volatile_cap", "75", "Most percent of a defender's max health one Volatile blast takes (0 no cap)", _, true, 0.0, true, 100.0);
	g_cvTraitVolatileRadius = CreateConVar("titan_mvm_charge_volatile_radius", "200", "Radius in units of a Volatile Cursed robot's blast", _, true, 50.0, true, 1000.0);
}

void Trait_OnMapStart()
{
	PrecacheSound(TRAIT_SOUND, true);
	PrecacheSound(TRAIT_FUSE_SOUND, true);
	PrecacheSound(TRAIT_BLAST_SOUND, true);
	Titan_PrecacheParticle(TRAIT_BLAST_PARTICLE);
}

bool Trait_On()
{
	return g_cvTrait.BoolValue;
}

int Trait_Traits(int client)
{
	return g_iTraits[client];
}

static bool Trait_Has(int client, int trait)
{
	return Charge_HasTrait(g_iTraits[client], trait);
}

void Trait_ArrivalSound()
{
	EmitSoundToAll(TRAIT_SOUND);
}

/** Two different traits for a living Cursed robot. */
void Trait_Roll(int client)
{
	g_iTraits[client] = Charge_TraitPair(GetRandomInt(0, TRAIT_TRAITS - 1), GetRandomInt(0, TRAIT_TRAITS - 2));
	float now = GetGameTime();
	g_fTraitNextPulse[client] = now + TRAIT_PULSE_EVERY;
	g_fTraitNextKritz[client] = now + TRAIT_KRITZ_EVERY;
	if (Trait_Has(client, TRAIT_HASTE))
	{
		TF2_AddCondition(client, TFCond_SpeedBuffAlly, TFCondDuration_Infinite);
	}
}

/** Takes off the conditions the traits gave a robot that stays in play. */
void Trait_Clear(int client, bool alive)
{
	int traits = g_iTraits[client];
	Trait_Forget(client);
	if (traits == 0 || !alive || !IsClientInGame(client) || !IsPlayerAlive(client))
	{
		return;
	}
	if (Charge_HasTrait(traits, TRAIT_HASTE))
	{
		TF2_RemoveCondition(client, TFCond_SpeedBuffAlly);
	}
	if (Charge_HasTrait(traits, TRAIT_UBER_PULSE))
	{
		TF2_RemoveCondition(client, TFCond_Ubercharged);
	}
	if (Charge_HasTrait(traits, TRAIT_KRITZ))
	{
		TF2_RemoveCondition(client, TFCond_Kritzkrieged);
	}
}

void Trait_Forget(int client)
{
	g_iTraits[client] = 0;
	g_fTraitNextPulse[client] = 0.0;
	g_fTraitNextKritz[client] = 0.0;
}

/** Every second for a living charged robot (charge.sp Timer_ChargeTick). */
void Trait_Tick(int client, float now)
{
	if (g_iTraits[client] == 0)
	{
		return;
	}
	if (Trait_Has(client, TRAIT_REGENERATING))
	{
		Trait_Heal(client, Charge_RegenHeal(g_iChargeMaxHealth[client]));
	}
	if (Trait_Has(client, TRAIT_UBER_PULSE) && now >= g_fTraitNextPulse[client])
	{
		TF2_AddCondition(client, TFCond_Ubercharged, TRAIT_PULSE_SECONDS);
		g_fTraitNextPulse[client] = now + TRAIT_PULSE_EVERY;
	}
	if (Trait_Has(client, TRAIT_KRITZ) && now >= g_fTraitNextKritz[client])
	{
		TF2_AddCondition(client, TFCond_Kritzkrieged, TRAIT_KRITZ_SECONDS);
		g_fTraitNextKritz[client] = now + TRAIT_KRITZ_EVERY;
	}
}

/** Heals up to the charged max health, never past it. */
static void Trait_Heal(int client, int amount)
{
	int health = GetClientHealth(client);
	int healed = Charge_Healed(health, amount, g_iChargeMaxHealth[client]);
	if (healed > health)
	{
		SetEntityHealth(client, healed);
	}
}

/**
 * From charge.sp's damage hook, after the charge damage: Ironclad takes less and is not
 * pushed; Vampiric heals on a hit on a defender; Hexed marks the defender it hits.
 */
bool Trait_OnHit(int victim, int attacker, float &damage, int &damagetype)
{
	bool changed = false;
	if (victim != attacker && Trait_Has(victim, TRAIT_IRONCLAD))
	{
		damage *= TRAIT_IRONCLAD_TAKEN;
		damagetype |= DMG_PREVENT_PHYSICS_FORCE;
		changed = true;
	}
	if (victim == attacker || attacker < 1 || attacker > MaxClients || g_iTraits[attacker] == 0
		|| !Visitor_IsFoe(g_bChargeGuest[attacker], victim))
	{
		return changed;
	}
	if (Trait_Has(attacker, TRAIT_VAMPIRIC) && IsClientInGame(attacker) && IsPlayerAlive(attacker))
	{
		Trait_Heal(attacker, Charge_VampiricHeal(damage, g_iChargeMaxHealth[attacker]));
	}
	if (Trait_Has(attacker, TRAIT_HEXED) && IsPlayerAlive(victim))
	{
		TF2_AddCondition(victim, TFCond_MarkedForDeath, TRAIT_HEX_SECONDS);
	}
	return changed;
}

/** A Cursed robot died with `maxHealth`: a Volatile one spins up, then blows (`guest`: at both teams). */
void Trait_OnDeath(int client, int maxHealth, bool guest)
{
	if (!Trait_Has(client, TRAIT_VOLATILE) || !IsClientInGame(client))
	{
		return;
	}
	float origin[3];
	GetClientAbsOrigin(client, origin);
	origin[2] += 24.0;
	EmitSoundToAll(TRAIT_FUSE_SOUND, SOUND_FROM_WORLD, SNDCHAN_AUTO, SNDLEVEL_SCREAMING, SND_NOFLAGS, SNDVOL_NORMAL, SNDPITCH_NORMAL, -1, origin);
	DataPack pack;
	CreateDataTimer(TRAIT_FUSE_SECONDS, Timer_TraitBlast, pack, TIMER_FLAG_NO_MAPCHANGE);
	pack.WriteFloat(origin[0]);
	pack.WriteFloat(origin[1]);
	pack.WriteFloat(origin[2]);
	pack.WriteCell(maxHealth);
	pack.WriteCell(guest);
}

public Action Timer_TraitBlast(Handle timer, DataPack pack)
{
	pack.Reset();
	float origin[3];
	origin[0] = pack.ReadFloat();
	origin[1] = pack.ReadFloat();
	origin[2] = pack.ReadFloat();
	int maxHealth = pack.ReadCell();
	bool guest = pack.ReadCell() != 0;
	Trait_Blast(origin, maxHealth, guest);
	return Plugin_Stop;
}

/** Hurts the living defenders in range that a wall does not cover. */
static void Trait_Blast(const float origin[3], int maxHealth, bool guest)
{
	EmitSoundToAll(TRAIT_BLAST_SOUND, SOUND_FROM_WORLD, SNDCHAN_AUTO, SNDLEVEL_SCREAMING, SND_NOFLAGS, SNDVOL_NORMAL, SNDPITCH_NORMAL, -1, origin);
	Titan_CreateParticleAt(TRAIT_BLAST_PARTICLE, origin, 3.0);
	float share = g_cvTraitVolatile.FloatValue;
	float radius = g_cvTraitVolatileRadius.FloatValue;
	float cap = g_cvTraitVolatileCap.FloatValue;
	for (int client = 1; client <= MaxClients; client++)
	{
		if (!Visitor_IsFoe(guest, client) || !IsPlayerAlive(client))
		{
			continue;
		}
		float centre[3];
		GetClientAbsOrigin(client, centre);
		centre[2] += 40.0;
		float damage = Charge_BlastDamage(maxHealth, share, GetVectorDistance(origin, centre), radius);
		if (damage <= 0.0)
		{
			continue;
		}
		TR_TraceRayFilter(origin, centre, MASK_SOLID_BRUSHONLY, RayType_EndPoint, Trait_BlastCover);
		if (TR_DidHit())
		{
			continue;
		}
		damage = Charge_CapBlast(damage, Trait_VictimMaxHealth(client), cap);
		// Through the damage hooks like any other hit (bypassHooks false).
		SDKHooks_TakeDamage(client, 0, 0, damage, DMG_BLAST, -1, NULL_VECTOR, origin, false);
	}
}

/** What covers a defender: the world and solid brushes, not players (the trace ends inside one). */
public bool Trait_BlastCover(int entity, int contentsMask)
{
	return entity < 1 || entity > MaxClients;
}

static int Trait_VictimMaxHealth(int client)
{
	int resource = GetPlayerResourceEntity();
	if (resource > 0 && IsValidEntity(resource))
	{
		int shown = GetEntProp(resource, Prop_Send, "m_iMaxHealth", _, client);
		if (shown > 0)
		{
			return shown;
		}
	}
	return GetEntProp(client, Prop_Data, "m_iMaxHealth");
}
