// titan-seasonal: stock skeleton mobs in Halloween (#102).
// TF2's tf_halloween_zombie_mob_enabled raises a mob of skeletons
// (tf_halloween_zombie_mob_spawn_count, stock 20) near the contested control
// point every tf_halloween_zombie_mob_spawn_interval seconds (stock 180) while
// the game sees Halloween. titan-server forces tf_forced_holiday 2 on every
// map but tf2ware, so TF2 alone would run it all year: the titan calendar
// decides here. The game only raises mobs on maps with control points and a
// nav mesh, so CTF / payload / trade / jump maps stay quiet on their own.
//
// - on: while the Halloween holiday is active, on servers where NPCs fit
//   (ZombieMob_Fits: no MvM / Attack on Teufort, no boss, deathrun, prop hunt,
//   SF2, jailbreak, zombie, SCP, dodgeball, minigame / ware, idle or sandbox
//   servers, no battle royale / WarioWare / TF2Ware maps);
// - off: the cvar goes back to the value it had before titan-seasonal turned
//   it on, when Halloween ends, on a map or server where it does not fit and
//   when the plugin unloads;
// - mob skeletons (Halloween team, no owner) die after ZOMBIE_MOB_MAX_LIFE so
//   mobs never pile up, and are removed at once when edicts run low;
// - a kill progresses law `kill_skeleton` like every tf_zombie (the horde.sp
//   damage hook and titan-law's `halloween_skeleton_killed` hook).
// `titan_halloween_zombie_mob 0` turns it off on a server.

#define ZOMBIE_MOB_MAX_LIFE 120.0
#define TF_TEAM_HALLOWEEN 5

ConVar g_cvZombieMob;
bool g_bZombieMobOn;
int g_iZombieMobPrevious;

void ZombieMob_Init()
{
	g_cvZombieMob = CreateConVar("titan_halloween_zombie_mob", "1",
		"In Halloween, turn on TF2's skeleton mobs (tf_halloween_zombie_mob_enabled) where they fit (0 = off)", _, true, 0.0, true, 1.0);
	g_cvZombieMob.AddChangeHook(OnZombieMobChanged);
}

public void OnZombieMobChanged(ConVar convar, const char[] oldValue, const char[] newValue)
{
	ZombieMob_Apply();
}

/** Servers and maps where roaming skeletons do not break the game mode. */
bool ZombieMob_Fits()
{
	if (Seasonal_IsMvM() || !Seasonal_IsNormalMode() || Seasonal_NoSpawnMode() || Seasonal_IsFarmMode() || Seasonal_IsDodgeball())
	{
		return false;
	}
	static const char excluded[][] = { "Boss Fight", "Jailbreak", "Zombie", "SCP", "Minigames", "Ware" };
	for (int i = 0; i < sizeof(excluded); i++)
	{
		if (Seasonal_ServerTypeContains(excluded[i]))
		{
			return false;
		}
	}
	return !(Seasonal_MapContains("arena_") || Seasonal_MapContains("vsh_") || Seasonal_MapContains("ff2_")
		|| Seasonal_MapContains("dr_") || Seasonal_MapContains("ph_") || Seasonal_MapContains("jb_")
		|| Seasonal_MapContains("ba_") || Seasonal_MapContains("zf_") || Seasonal_MapContains("szf_")
		|| Seasonal_MapContains("tfdb_") || Seasonal_MapContains("mge_"));
}

/** Calendar_ApplyCvars: map start, bootstrap, `sm_fh` and the cvar above. */
void ZombieMob_Apply()
{
	ConVar mob = FindConVar("tf_halloween_zombie_mob_enabled");
	if (mob == null)
	{
		return;
	}
	bool want = Holiday_Active(Holiday_Halloween) && g_cvZombieMob != null && g_cvZombieMob.BoolValue && ZombieMob_Fits();
	if (want)
	{
		if (!g_bZombieMobOn)
		{
			g_iZombieMobPrevious = mob.IntValue;
			g_bZombieMobOn = true;
		}
		mob.SetInt(1);
	}
	else
	{
		ZombieMob_Restore();
	}
}

void ZombieMob_Restore()
{
	if (!g_bZombieMobOn)
	{
		return;
	}
	g_bZombieMobOn = false;
	ConVar mob = FindConVar("tf_halloween_zombie_mob_enabled");
	if (mob != null)
	{
		mob.SetInt(g_iZombieMobPrevious);
	}
}

void ZombieMob_OnEntityCreated(int entity, const char[] classname)
{
	if (g_bZombieMobOn && entity > MaxClients && StrEqual(classname, "tf_zombie"))
	{
		// The game sets the mob's team and owner after creating it: look next frame.
		RequestFrame(Frame_ZombieMobSpawned, EntIndexToEntRef(entity));
	}
}

public void Frame_ZombieMobSpawned(int ref)
{
	int skeleton = EntRefToEntIndex(ref);
	if (skeleton == INVALID_ENT_REFERENCE || GetEntProp(skeleton, Prop_Send, "m_iTeamNum") != TF_TEAM_HALLOWEEN
		|| GetEntPropEnt(skeleton, Prop_Send, "m_hOwnerEntity") != -1)
	{
		return;
	}
	if (!Titan_CanSpawnEntity())
	{
		RemoveEntity(skeleton);
		return;
	}
	Titan_KillEntityIn(skeleton, ZOMBIE_MOB_MAX_LIFE);
}
