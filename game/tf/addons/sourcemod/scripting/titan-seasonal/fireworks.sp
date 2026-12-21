// titan-seasonal: fireworks over the map (titantf/titan#1243), the old MvM
// victory fireworks (Plugins/_inactive/fireworks_mvm.sp, fired on
// mvm_mission_complete) brought over for the New Year: every 0.3 to 0.7 s a
// few flare shells go up from the ground in the open and burst into a stock
// particle under the sky.
//
// Changed from the old plugin: no custom sounds to download (stock flare
// launch and detonator sounds instead of sound/fireworks/*.mp3), no particle
// list or per-map position file (a fixed list of stock effects and sky.sp's
// play area, not the sky_camera, which is in the skybox room), and the shells
// pass through everything (noclip, not solid), so they never hit a player,
// a building or the sky. Edict room is checked before every entity
// (Titan_CanSpawnEntity) and at most FW_MAX_SHELLS are up at once.

#define FW_FLARE_CLASS  "tf_projectile_flare"
#define FW_SPEED        1100.0
#define FW_MAX_SHELLS   12
#define FW_SOUND_LAUNCH "weapons/flare_detonator_launch.wav"
#define FW_SOUND_BURST  "weapons/flare_detonator_explode.wav"

static const char g_sFireworkBursts[][] =
{
	"utaunt_firework_teamcolor_red",
	"utaunt_firework_teamcolor_blue",
	"ExplosionCore_MidAir_Flare",
	"bday_confetti",
	"achieved"
};

static int s_iFwUntil;      // unix time the fireworks stop (0 = off)
static int s_iFwShells;     // shells up right now
static int s_iFwLaunched;   // shells launched by this show
static Handle s_hFwTimer;

void Fireworks_OnMapStart()
{
	s_iFwUntil = 0;
	s_iFwShells = 0;
	s_hFwTimer = null; // TIMER_FLAG_NO_MAPCHANGE ended it
	PrecacheSound(FW_SOUND_LAUNCH);
	PrecacheSound(FW_SOUND_BURST);
	for (int i = 0; i < sizeof(g_sFireworkBursts); i++)
	{
		Titan_PrecacheParticle(g_sFireworkBursts[i]);
	}
	Titan_PrecacheParticle("lowV_impactglow");
}

/** Shells launched by the last (or current) show. */
int Fireworks_Launched()
{
	return s_iFwLaunched;
}

/** Fireworks until unix time `until` (a running show is extended). */
void Fireworks_Start(int until)
{
	if (s_iFwUntil == 0)
	{
		s_iFwLaunched = 0;
	}
	s_iFwUntil = until;
	if (s_hFwTimer == null)
	{
		s_hFwTimer = CreateTimer(GetRandomFloat(0.05, 0.3), Timer_Fireworks, _, TIMER_FLAG_NO_MAPCHANGE);
	}
}

void Fireworks_Stop()
{
	s_iFwUntil = 0;
}

public Action Timer_Fireworks(Handle timer)
{
	s_hFwTimer = null;
	if (s_iFwUntil == 0 || GetTime() >= s_iFwUntil)
	{
		s_iFwUntil = 0;
		return Plugin_Stop;
	}
	int salvo = GetRandomInt(1, 4);
	for (int i = 0; i < salvo && s_iFwShells < FW_MAX_SHELLS; i++)
	{
		Fireworks_Launch();
	}
	s_hFwTimer = CreateTimer(GetRandomFloat(0.3, 0.7), Timer_Fireworks, _, TIMER_FLAG_NO_MAPCHANGE);
	return Plugin_Stop;
}

/** One shell from the ground in the open, up to a random height under the sky. */
static void Fireworks_Launch()
{
	float pos[3], burstZ;
	if (!Titan_CanSpawnEntity() || !Sky_LaunchSpot(pos, burstZ))
	{
		return;
	}
	int shell = CreateEntityByName(FW_FLARE_CLASS);
	if (shell <= MaxClients || !IsValidEntity(shell))
	{
		return; // refused near the edict limit (titan-server edicts.sp)
	}
	SetEntProp(shell, Prop_Send, "m_iTeamNum", GetRandomInt(2, 3)); // red or blue trail
	DispatchSpawn(shell);
	SetEntityMoveType(shell, MOVETYPE_NOCLIP);
	SetEntProp(shell, Prop_Send, "m_nSolidType", 0);   // SOLID_NONE: touches nothing
	SetEntProp(shell, Prop_Send, "m_usSolidFlags", 4); // FSOLID_NOT_SOLID
	SetEntProp(shell, Prop_Send, "m_CollisionGroup", 1); // COLLISION_GROUP_DEBRIS
	float angles[3] = { -90.0, 0.0, 0.0 };
	float velocity[3] = { 0.0, 0.0, FW_SPEED };
	TeleportEntity(shell, pos, angles, velocity);
	float top = GetRandomFloat(pos[2] + (burstZ - pos[2]) * 0.55, burstZ);
	float flight = (top - pos[2]) / FW_SPEED;
	flight = flight < 0.3 ? 0.3 : (flight > 2.5 ? 2.5 : flight);
	EmitSoundToAll(FW_SOUND_LAUNCH, SOUND_FROM_WORLD, SNDCHAN_AUTO, SNDLEVEL_SCREAMING, SND_NOFLAGS, 0.6, GetRandomInt(90, 110), _, pos);
	s_iFwShells++;
	s_iFwLaunched++;
	CreateTimer(flight, Timer_FireworkBurst, EntIndexToEntRef(shell), TIMER_FLAG_NO_MAPCHANGE);
}

/** The shell bursts: a random stock effect, a glow and the bang, heard over the whole map. */
public Action Timer_FireworkBurst(Handle timer, int ref)
{
	if (s_iFwShells > 0)
	{
		s_iFwShells--;
	}
	int shell = EntRefToEntIndex(ref);
	if (shell == INVALID_ENT_REFERENCE)
	{
		return Plugin_Stop;
	}
	float pos[3];
	GetEntPropVector(shell, Prop_Data, "m_vecAbsOrigin", pos);
	RemoveEntity(shell);
	Titan_CreateParticleAt(g_sFireworkBursts[GetRandomInt(0, sizeof(g_sFireworkBursts) - 1)], pos, 3.0);
	Titan_CreateParticleAt("lowV_impactglow", pos, 0.5);
	EmitSoundToAll(FW_SOUND_BURST, SOUND_FROM_WORLD, SNDCHAN_AUTO, SNDLEVEL_GUNFIRE, SND_NOFLAGS, 1.0, GetRandomInt(85, 115), _, pos);
	return Plugin_Stop;
}
