// titan-missions: each zone objective's own look (#1277), stock TF2 models and
// particles only, so players download nothing. Drawn from the zone ring's tick
// (sidequest-zones.sp), made on the first tick of a kind and removed when the
// quest ends (SideQuestKinds_End):
//   capture  a TF2 control point (cap_point_base and its hologram), neutral
//            until won, with the quest team's teleporter swirl while only
//            the quest team stands on it
//   defend   the same control point, already in the quest team's colour
//   hotzone  the same control point in the colour of the team holding it
//   extract  a portal: the MvM robot teleporter glow and a MONOCULUS vortex
//   defuse   a bomb site: a smoke column over the bomb and a pulsing ring
// The other zone kinds keep only the ring.

#define SQ_LOOK_BASE "models/props_gameplay/cap_point_base.mdl"
#define SQ_LOOK_HOLOGRAM "models/effects/cappoint_hologram.mdl"
#define SQ_LOOK_SWIRL_RED "teleporter_red_charged"
#define SQ_LOOK_SWIRL_BLU "teleporter_blue_charged"
#define SQ_LOOK_PORTAL_GLOW "teleporter_mvm_bot_persist"
#define SQ_LOOK_PORTAL_VORTEX "eyeboss_tp_vortex"
#define SQ_LOOK_BOMB_SMOKE "smoke_marker"
#define SQ_LOOK_BOMB_RING "ping_circle"
#define SQ_LOOK_HOLOGRAM_HEIGHT 8.0
#define SQ_LOOK_PORTAL_PULSE 3.0 // the vortex plays once, so it is remade this often
#define SQ_LOOK_BOMB_PULSE 2.0

static int s_iSqLookKind = SQ_KIND_NONE; // the kind the entities below dress
static int s_iSqLookBase = INVALID_ENT_REFERENCE;
static int s_iSqLookHologram = INVALID_ENT_REFERENCE;
static int s_iSqLookLoop = INVALID_ENT_REFERENCE; // the looping particle
static int s_iSqLookLoopTeam;                     // the team colour of the loop (0: none)
static float s_flSqLookPulseAt;                   // game time of the next pulse
bool g_bSqLookCapturing;                          // capture: only the quest team is on the point (sidequest-capture.sp)

void SideQuestLook_OnMapStart()
{
	PrecacheModel(SQ_LOOK_BASE, true);
	PrecacheModel(SQ_LOOK_HOLOGRAM, true);
	Titan_PrecacheParticle(SQ_LOOK_SWIRL_RED);
	Titan_PrecacheParticle(SQ_LOOK_SWIRL_BLU);
	Titan_PrecacheParticle(SQ_LOOK_PORTAL_GLOW);
	Titan_PrecacheParticle(SQ_LOOK_PORTAL_VORTEX);
	Titan_PrecacheParticle(SQ_LOOK_BOMB_SMOKE);
	Titan_PrecacheParticle(SQ_LOOK_BOMB_RING);
	// The last map's entities are gone with it.
	s_iSqLookKind = SQ_KIND_NONE;
	s_iSqLookBase = INVALID_ENT_REFERENCE;
	s_iSqLookHologram = INVALID_ENT_REFERENCE;
	s_iSqLookLoop = INVALID_ENT_REFERENCE;
	s_iSqLookLoopTeam = 0;
	s_flSqLookPulseAt = 0.0;
}

/** The control point skin of `team`: 0 neutral, 1 RED, 2 BLU (TF2's team_control_point). */
static int SideQuestLook_Skin(int team)
{
	if (team == view_as<int>(TFTeam_Red))
	{
		return 1;
	}
	return team == view_as<int>(TFTeam_Blue) ? 2 : 0;
}

/** A non-solid stock prop at the zone, `height` over the ground; INVALID_ENT_REFERENCE when it could not be made. */
static int SideQuestLook_Prop(const char[] model, float height)
{
	if (!Titan_CanSpawnEntity())
	{
		return INVALID_ENT_REFERENCE;
	}
	int prop = CreateEntityByName("prop_dynamic_override");
	if (prop <= MaxClients)
	{
		return INVALID_ENT_REFERENCE;
	}
	DispatchKeyValue(prop, "model", model);
	DispatchKeyValue(prop, "solid", "0");
	DispatchKeyValue(prop, "disableshadows", "1");
	DispatchKeyValue(prop, "targetname", "titan_sidequest_look");
	if (!DispatchSpawn(prop))
	{
		RemoveEntity(prop);
		return INVALID_ENT_REFERENCE;
	}
	float at[3];
	at[0] = g_flSqZone[0];
	at[1] = g_flSqZone[1];
	at[2] = g_flSqZone[2] + height;
	TeleportEntity(prop, at, NULL_VECTOR, NULL_VECTOR);
	return EntIndexToEntRef(prop);
}

static void SideQuestLook_Kill(int &ref)
{
	int entity = EntRefToEntIndex(ref);
	ref = INVALID_ENT_REFERENCE;
	if (entity > MaxClients && IsValidEntity(entity))
	{
		RemoveEntity(entity);
	}
}

/** The zone, `height` over the ground. */
static void SideQuestLook_At(float at[3], float height)
{
	at[0] = g_flSqZone[0];
	at[1] = g_flSqZone[1];
	at[2] = g_flSqZone[2] + height;
}

/** The looping particle `effect` (made once; `team` is the colour it stands for). */
static void SideQuestLook_Loop(const char[] effect, int team, float height)
{
	if (s_iSqLookLoopTeam == team && EntRefToEntIndex(s_iSqLookLoop) > MaxClients)
	{
		return;
	}
	SideQuestLook_Kill(s_iSqLookLoop);
	s_iSqLookLoopTeam = team;
	if (effect[0] == '\0')
	{
		return;
	}
	float at[3];
	SideQuestLook_At(at, height);
	int particle = Titan_CreateParticleAt(effect, at);
	s_iSqLookLoop = particle > MaxClients ? EntIndexToEntRef(particle) : INVALID_ENT_REFERENCE;
}

/** A one-shot particle remade every `every` seconds. */
static void SideQuestLook_Pulse(const char[] effect, float height, float every)
{
	float now = GetGameTime();
	if (now < s_flSqLookPulseAt)
	{
		return;
	}
	s_flSqLookPulseAt = now + every;
	float at[3];
	SideQuestLook_At(at, height);
	Titan_CreateParticleAt(effect, at, every + 0.5);
}

/** The control point: base and hologram in the colour of `team` (0 neutral). */
static void SideQuestLook_Point(int team)
{
	if (EntRefToEntIndex(s_iSqLookBase) <= MaxClients)
	{
		s_iSqLookBase = SideQuestLook_Prop(SQ_LOOK_BASE, 0.0);
	}
	if (EntRefToEntIndex(s_iSqLookHologram) <= MaxClients)
	{
		s_iSqLookHologram = SideQuestLook_Prop(SQ_LOOK_HOLOGRAM, SQ_LOOK_HOLOGRAM_HEIGHT);
	}
	// Same value again sends nothing, so this is set every tick.
	int skin = SideQuestLook_Skin(team);
	int base = EntRefToEntIndex(s_iSqLookBase);
	if (base > MaxClients)
	{
		SetEntProp(base, Prop_Send, "m_nSkin", skin);
	}
	int hologram = EntRefToEntIndex(s_iSqLookHologram);
	if (hologram > MaxClients)
	{
		SetEntProp(hologram, Prop_Send, "m_nSkin", skin);
		// team_control_point's default hologram bodygroups: 3 unowned, 1 owned.
		SetEntProp(hologram, Prop_Send, "m_nBody", skin == 0 ? 3 : 1);
	}
}

/**
 * Every zone tick: dresses the zone for the running kind. `team` is the
 * ring's colour (the quest team, or the race zone's holder, 0 for nobody),
 * `contested` true while both teams stand in it.
 */
void SideQuestLook_Tick(int team, bool contested)
{
	if (s_iSqLookKind != g_iSqKind)
	{
		SideQuestLook_End();
		s_iSqLookKind = g_iSqKind;
	}
	switch (g_iSqKind)
	{
		case SQ_KIND_CAPTURE:
		{
			SideQuestLook_Point(0);
			int swirl = g_bSqLookCapturing && !contested ? team : 0;
			char effect[32];
			if (swirl == view_as<int>(TFTeam_Red))
			{
				strcopy(effect, sizeof(effect), SQ_LOOK_SWIRL_RED);
			}
			else if (swirl == view_as<int>(TFTeam_Blue))
			{
				strcopy(effect, sizeof(effect), SQ_LOOK_SWIRL_BLU);
			}
			SideQuestLook_Loop(effect, swirl, 4.0);
		}
		case SQ_KIND_DEFEND:
		{
			SideQuestLook_Point(team);
		}
		case SQ_KIND_HOTZONE:
		{
			SideQuestLook_Point(contested ? 0 : team);
		}
		case SQ_KIND_EXTRACT:
		{
			SideQuestLook_Loop(SQ_LOOK_PORTAL_GLOW, 1, 4.0);
			SideQuestLook_Pulse(SQ_LOOK_PORTAL_VORTEX, 64.0, SQ_LOOK_PORTAL_PULSE);
		}
		case SQ_KIND_DEFUSE:
		{
			SideQuestLook_Loop(SQ_LOOK_BOMB_SMOKE, 1, 8.0);
			SideQuestLook_Pulse(SQ_LOOK_BOMB_RING, 4.0, SQ_LOOK_BOMB_PULSE);
		}
	}
}

/** The quest ended (or another kind runs): every look entity goes. */
void SideQuestLook_End()
{
	SideQuestLook_Kill(s_iSqLookBase);
	SideQuestLook_Kill(s_iSqLookHologram);
	SideQuestLook_Kill(s_iSqLookLoop);
	s_iSqLookLoopTeam = 0;
	s_flSqLookPulseAt = 0.0;
	s_iSqLookKind = SQ_KIND_NONE; // g_bSqLookCapturing is set by every capture tick
}
