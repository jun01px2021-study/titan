// Game hooks that turn into signals: the entity outputs named in this map's
// config, MvM wave events, robot deaths and spawns, RED deaths and the map's
// own end (mission complete, or the config's "finish" relay: Machine Attacks
// maps change level themselves and their wave never completes).
//
// An output key whose class is a glob (`*:secret_button#5818643.OnDamaged`)
// is resolved against the map's entities at load and after every round
// restart: each matching entity's real class gets a class-wide output hook.

ArrayList g_Hooked;   // "class.Output" pairs hooked for this map
ArrayList g_Wild;     // output keys with a glob class, resolved per round

void Hooks_Init()
{
	g_Hooked = new ArrayList(ByteCountToCells(MVMC_SIG));
	g_Wild = new ArrayList(ByteCountToCells(MVMC_SIG));
	HookEvent("mvm_begin_wave", Hooks_WaveBegin);
	HookEvent("mvm_wave_complete", Hooks_WaveComplete);
	HookEvent("mvm_wave_failed", Hooks_WaveFailed);
	HookEvent("mvm_mission_complete", Hooks_MissionComplete);
	HookEvent("mvm_tank_destroyed_by_players", Hooks_TankDestroyed, EventHookMode_PostNoCopy);
	HookEvent("player_death", Hooks_PlayerDeath);
	HookEvent("player_spawn", Hooks_PlayerSpawn);
	HookEvent("teamplay_round_start", Hooks_RoundStart, EventHookMode_PostNoCopy);
}

/** Hook every `class:…​.Output` the loaded challenges name. */
void Hooks_OnMapLoaded()
{
	Challenge c;
	for (int i = 0; i < g_Challenges.Length; i++)
	{
		g_Challenges.GetArray(i, c);
		Hooks_Pattern(c.start);
		Hooks_Pattern(c.goal);
		Hooks_List(c.fail);
		Hooks_List(c.need);
	}
	Hooks_List(g_sFinish);
	Hooks_Resolve();
}

void Hooks_OnMapEnd()
{
	char pair[MVMC_SIG], cls[64];
	for (int i = 0; i < g_Hooked.Length; i++)
	{
		g_Hooked.GetString(i, pair, sizeof(pair));
		int dot = FindCharInString(pair, '.');
		strcopy(cls, dot + 1 < sizeof(cls) ? dot + 1 : sizeof(cls), pair);
		UnhookEntityOutput(cls, pair[dot + 1], Hooks_Output);
	}
	g_Hooked.Clear();
	g_Wild.Clear();
}

void Hooks_List(const char[] list)
{
	if (list[0] == '\0')
	{
		return;
	}
	char parts[MVMC_MAX_NEED][MVMC_SIG];
	int n = ExplodeString(list, "|", parts, sizeof(parts), sizeof(parts[]));
	for (int i = 0; i < n; i++)
	{
		Hooks_Pattern(parts[i]);
	}
}

void Hooks_Pattern(const char[] sig)
{
	int colon = FindCharInString(sig, ':');
	int dot = FindCharInString(sig, '.', true);
	if (colon <= 0 || dot <= colon || Sig_IsSpecial(sig))
	{
		return;
	}
	char cls[64];
	strcopy(cls, colon + 1 < sizeof(cls) ? colon + 1 : sizeof(cls), sig);
	if (StrContains(cls, "*") == -1)
	{
		Hooks_Class(cls, sig[dot + 1]);
	}
	else if (g_Wild.FindString(sig) == -1)
	{
		g_Wild.PushString(sig);
	}
}

/** One class-wide output hook per class and output. */
void Hooks_Class(const char[] cls, const char[] output)
{
	char pair[MVMC_SIG];
	FormatEx(pair, sizeof(pair), "%s.%s", cls, output);
	if (g_Hooked.FindString(pair) != -1)
	{
		return;
	}
	g_Hooked.PushString(pair);
	HookEntityOutput(cls, output, Hooks_Output);
}

/** Hook the real class of every entity a glob-class key names. */
void Hooks_Resolve()
{
	if (g_Wild.Length == 0)
	{
		return;
	}
	char sig[MVMC_SIG], head[MVMC_SIG], key[MVMC_SIG], cls[64], name[96];
	int max = GetMaxEntities();
	for (int i = 0; i < g_Wild.Length; i++)
	{
		g_Wild.GetString(i, sig, sizeof(sig));
		int dot = FindCharInString(sig, '.', true);
		strcopy(head, dot + 1 < sizeof(head) ? dot + 1 : sizeof(head), sig);
		for (int ent = MaxClients + 1; ent < max; ent++)
		{
			if (!IsValidEntity(ent) || !GetEntityClassname(ent, cls, sizeof(cls)) || !HasEntProp(ent, Prop_Data, "m_iHammerID"))
			{
				continue;
			}
			GetEntPropString(ent, Prop_Data, "m_iName", name, sizeof(name));
			FormatEx(key, sizeof(key), "%s:%s#%d", cls, name, GetEntProp(ent, Prop_Data, "m_iHammerID"));
			if (Sig_Glob(head, key))
			{
				Hooks_Class(cls, sig[dot + 1]);
			}
		}
	}
}

/** A wave failure restarts the round and respawns the map's entities. */
void Hooks_RoundStart(Event event, const char[] name, bool dontBroadcast)
{
	if (g_bLoaded)
	{
		RequestFrame(Hooks_ResolveFrame);
	}
	Sword_OnRoundStart();
}

void Hooks_ResolveFrame()
{
	if (g_bLoaded)
	{
		Hooks_Resolve();
	}
}

void Hooks_Output(const char[] output, int caller, int activator, float delay)
{
	if (!g_bLoaded || !IsValidEntity(caller))
	{
		return;
	}
	char cls[64], name[96], key[MVMC_SIG];
	GetEntityClassname(caller, cls, sizeof(cls));
	GetEntPropString(caller, Prop_Data, "m_iName", name, sizeof(name));
	FormatEx(key, sizeof(key), "%s:%s#%d.%s", cls, name, GetEntProp(caller, Prop_Data, "m_iHammerID"), output);
	Sig_Fire(key, activator);
}

void Hooks_WaveBegin(Event event, const char[] name, bool dontBroadcast)
{
	int wave = event.GetInt("wave_index") + 1;
	// A run that starts past wave 1 or jumps ahead (mvm_jumptowave) is not a full run.
	if (wave > g_iWave + 1)
	{
		g_bSkipped = true;
	}
	g_iWave = wave;
	Sig_Fire("wave_start");
}

void Hooks_WaveComplete(Event event, const char[] name, bool dontBroadcast)
{
	Sig_Fire("wave_complete");
}

void Hooks_WaveFailed(Event event, const char[] name, bool dontBroadcast)
{
	Sig_Fire("wave_failed");
}

void Hooks_MissionComplete(Event event, const char[] name, bool dontBroadcast)
{
	Sig_Finish();
}

void Hooks_TankDestroyed(Event event, const char[] name, bool dontBroadcast)
{
	Sig_Fire("tank_destroyed");
}

void Hooks_PlayerDeath(Event event, const char[] name, bool dontBroadcast)
{
	if (!g_bLoaded || (event.GetInt("death_flags") & TF_DEATHFLAG_DEADRINGER))
	{
		return;
	}
	int victim = GetClientOfUserId(event.GetInt("userid"));
	if (Mvmc_IsRedHuman(victim))
	{
		Hooks_RedDeath(event.GetInt("inflictor_entindex"));
	}
	else if (Mvmc_IsRobot(victim) && !Titan_IsForcedRobot(victim)) // staff's robots count for nothing (#1639)
	{
		Hooks_RobotDeath(event, victim);
	}
}

void Hooks_RedDeath(int inflictor)
{
	Sig_Fire("red_death");
	if (inflictor <= MaxClients || !IsValidEntity(inflictor))
	{
		return;
	}
	char name[96], sig[MVMC_SIG];
	GetEntPropString(inflictor, Prop_Data, "m_iName", name, sizeof(name));
	if (name[0] != '\0')
	{
		FormatEx(sig, sizeof(sig), "death:%s", name);
		Sig_Fire(sig);
	}
	FormatEx(sig, sizeof(sig), "death:#%d", GetEntProp(inflictor, Prop_Data, "m_iHammerID"));
	Sig_Fire(sig);
}

void Hooks_RobotDeath(Event event, int victim)
{
	KillInfo k;
	GetClientName(victim, k.name, sizeof(k.name));
	if (HasEntProp(victim, Prop_Send, "m_iszClassIcon"))
	{
		GetEntPropString(victim, Prop_Send, "m_iszClassIcon", k.icon, sizeof(k.icon));
	}
	event.GetString("weapon", k.weapon, sizeof(k.weapon));   // e.g. "spellbook_fireball"
	k.item = event.GetInt("weapon_def_index");
	int custom = event.GetInt("customkill");
	k.headshot = custom == 1 || custom == 51;   // TF_CUSTOM_HEADSHOT, TF_CUSTOM_HEADSHOT_DECAPITATION
	k.crit = event.GetInt("crit_type") == 2;
	k.giant = GetEntProp(victim, Prop_Send, "m_bIsMiniBoss") != 0;
	int attacker = GetClientOfUserId(event.GetInt("attacker"));
	if (attacker > 0 && IsClientInGame(attacker) && GetClientTeam(attacker) == view_as<int>(TFTeam_Red))
	{
		int melee = GetPlayerWeaponSlot(attacker, TFWeaponSlot_Melee);
		k.melee = melee != -1 && melee == GetEntPropEnt(attacker, Prop_Send, "m_hActiveWeapon")
			&& GetEntProp(melee, Prop_Send, "m_iItemDefinitionIndex") == k.item;
	}
	char lower[64];
	strcopy(lower, sizeof(lower), k.name);
	Sig_Lower(lower);
	int deaths;
	g_Deaths.GetValue(lower, deaths);
	k.ordinal = ++deaths;
	g_Deaths.SetValue(lower, deaths);
	Sig_Kill(k);
}

void Hooks_PlayerSpawn(Event event, const char[] name, bool dontBroadcast)
{
	if (g_bLoaded)
	{
		RequestFrame(Hooks_RobotSpawned, event.GetInt("userid"));
	}
}

/** Next frame: the robot has its pop name and giant flag by then. */
void Hooks_RobotSpawned(int userid)
{
	int client = GetClientOfUserId(userid);
	if (!Mvmc_IsRobot(client) || !IsPlayerAlive(client) || Titan_IsForcedRobot(client))
	{
		return;
	}
	char robot[64], sig[MVMC_SIG];
	GetClientName(client, robot, sizeof(robot));
	FormatEx(sig, sizeof(sig), "spawn:%s", robot);
	Sig_Fire(sig);
	if (GetEntProp(client, Prop_Send, "m_bIsMiniBoss") != 0)
	{
		Sig_Fire("giant_spawn");
	}
}
