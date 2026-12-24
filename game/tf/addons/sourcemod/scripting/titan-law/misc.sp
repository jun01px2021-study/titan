// Halloween, pickups, spawns and external plugin forwards (legacy
// titan/law/event.sp "Halloween" / "Others" / "External",
// titan/external/goomba.sp).

void Misc_Init()
{
	HookEvent("halloween_soul_collected", Misc_SoulCollected);
	HookEvent("halloween_skeleton_killed", Misc_SkeletonKilled);
	HookEvent("halloween_pumpkin_grab", Misc_PumpkinGrab);
	HookEvent("player_spawn", Misc_PlayerSpawn);

	HookEntityOutput("item_healthkit_small", "OnPlayerTouch", Misc_HealthKit);
	HookEntityOutput("item_healthkit_medium", "OnPlayerTouch", Misc_HealthKit);
	HookEntityOutput("item_healthkit_full", "OnPlayerTouch", Misc_HealthKit);
	HookEntityOutput("item_ammopack_small", "OnPlayerTouch", Misc_AmmoPack);
	HookEntityOutput("item_ammopack_medium", "OnPlayerTouch", Misc_AmmoPack);
	HookEntityOutput("item_ammopack_full", "OnPlayerTouch", Misc_AmmoPack);
}

public void Misc_SoulCollected(Event event, const char[] name, bool dontBroadcast)
{
	Law_Fire(GetClientOfUserId(event.GetInt("collecting_player")), 0, LAW_COLLECT_SOUL, event.GetInt("soul_count"));
}

public void Misc_SkeletonKilled(Event event, const char[] name, bool dontBroadcast)
{
	Law_Fire(GetClientOfUserId(event.GetInt("player")), 0, LAW_KILL_SKELETON);
}

void Misc_OnEntityCreated(int entity, const char[] classname)
{
	if (entity > MaxClients && StrEqual(classname, "tf_zombie"))
	{
		SDKHook(entity, SDKHook_OnTakeDamage, Misc_SkeletonHurt);
	}
}

/** Law `damage_skeleton` (titantf/titan#356): what the hit takes of a skeleton's health, not more than it has left. */
public Action Misc_SkeletonHurt(int skeleton, int &attacker, int &inflictor, float &damage, int &damagetype,
	int &weapon, float damageForce[3], float damagePosition[3], int damagecustom)
{
	int amount = RoundFloat(damage);
	int health = GetEntProp(skeleton, Prop_Data, "m_iHealth");
	if (g_bFarmServer || amount <= 0 || health <= 0 || !QL_IsHuman(attacker)
		|| GetEntProp(skeleton, Prop_Send, "m_iTeamNum") == GetClientTeam(attacker))
	{
		return Plugin_Continue;
	}
	static bool said;
	if (!said)
	{
		said = true;
		LogMessage("titan-law: damage on skeletons counts (damage_skeleton)");
	}
	Weapon_BeginTankHit(attacker, (damagetype & DMG_CRIT) != 0);
	Law_Fire(attacker, 0, LAW_DAMAGE_SKELETON, amount < health ? amount : health);
	Weapon_EndEvent();
	return Plugin_Continue;
}

public void Misc_PumpkinGrab(Event event, const char[] name, bool dontBroadcast)
{
	Law_Fire(GetClientOfUserId(event.GetInt("userid")), 0, LAW_PUMPKIN_GRAB);
}

/** One-life streaks restart (legacy `internal_spawn`, never hooked in legacy). */
public void Misc_PlayerSpawn(Event event, const char[] name, bool dontBroadcast)
{
	Law_Fire(GetClientOfUserId(event.GetInt("userid")), 0, LAW_INTERNAL_SPAWN);
}

public void Misc_HealthKit(const char[] output, int caller, int activator, float delay)
{
	Law_Fire(activator, 0, LAW_USE_HEALTHKIT);
}

public void Misc_AmmoPack(const char[] output, int caller, int activator, float delay)
{
	Law_Fire(activator, 0, LAW_USE_AMMOPACK);
}

/** Legacy titan/event.sp TF2_OnConditionRemoved: a live player recovering from a daze (stun). */
public void TF2_OnConditionRemoved(int client, TFCond condition)
{
	if (condition == TFCond_Dazed && client > 0 && client <= MaxClients && IsClientInGame(client) && IsPlayerAlive(client))
	{
		Law_Fire(client, 0, LAW_DAZE_END);
	}
}

/** goomba forward (legacy titan/external/goomba.sp): stomps progress `stomp`. */
public Action OnStomp(int attacker, int victim, float &damageMultiplier, float &damageBonus, float &jumpPower)
{
	if (victim > 0 && victim <= MaxClients && IsClientInGame(victim))
	{
		Law_Fire(attacker, victim, LAW_STOMP);
	}
	return Plugin_Continue;
}

/** Slender Fortress forwards (legacy Law_OnClientCollectPage / Law_OnClientEscape). */
public void SF2_OnClientCollectPage(int pageEnt, int client)
{
	Law_Fire(client, 0, LAW_SF_FINDITEM);
}

public void SF2_OnClientEscape(int client)
{
	Law_Fire(client, 0, LAW_SF_ESCAPE);
}
