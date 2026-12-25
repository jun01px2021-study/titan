// Tank battle test: what is measured from tt_battle until a team wins the round.

/** tt_battle: measure from now until a round is won. */
public Action Command_Battle(int args)
{
	g_bBattle = true;
	g_flBegan = GetGameTime();
	g_iWrecks[RED] = 0;
	g_iWrecks[BLU] = 0;
	return Plugin_Handled;
}

public Action Timer_Sample(Handle timer)
{
	if (!g_bBattle)
	{
		return Plugin_Continue;
	}
	for (int client = 1; client <= MaxClients; client++)
	{
		int part[Part_Count];
		if (!Plays(client) || Parts(client, part) != Part_Count)
		{
			g_flTankSince[client] = 0.0;
			continue;
		}
		if (g_flTankSince[client] == 0.0)
		{
			g_flTankSince[client] = GetGameTime();
		}
		if (GetGameTime() - g_flTankSince[client] < SETTLE)
		{
			continue;
		}
		float velocity[3];
		GetEntPropVector(client, Prop_Data, "m_vecAbsVelocity", velocity);
		velocity[2] = 0.0;
		float speed = GetVectorLength(velocity);
		g_iSamples++;
		g_iTooFast += speed > TOO_FAST ? 1 : 0;
		g_flTopSpeed = speed > g_flTopSpeed ? speed : g_flTopSpeed;
		g_flDriven[client] += speed * SAMPLE;
		if (speed > 100.0)
		{
			g_iMoving++;
			g_iRolling += GetEntPropFloat(part[Part_Left], Prop_Send, "m_flPlaybackRate") > 0.5
				&& GetEntPropFloat(part[Part_Right], Prop_Send, "m_flPlaybackRate") > 0.5 ? 1 : 0;
		}
	}
	return Plugin_Continue;
}

public void OnEntityCreated(int entity, const char[] classname)
{
	if (g_bBattle && StrEqual(classname, "tf_projectile_rocket"))
	{
		RequestFrame(Frame_Rocket, EntIndexToEntRef(entity));
	}
}

public void Frame_Rocket(int ref)
{
	int rocket = EntRefToEntIndex(ref);
	if (rocket == INVALID_ENT_REFERENCE)
	{
		return;
	}
	float velocity[3];
	GetEntPropVector(rocket, Prop_Data, "m_vecAbsVelocity", velocity);
	Widen(g_flShellSpeed, GetVectorLength(velocity), g_iShells == 0);
	Widen(g_flShellDamage, GetEntDataFloat(rocket, g_iDamageOffset), g_iShells == 0);
	g_iShells++;
	int owner = GetEntPropEnt(rocket, Prop_Send, "m_hOwnerEntity");
	if (owner < 1 || owner > MaxClients)
	{
		return;
	}
	float gap = GetGameTime() - g_flShot[owner];
	if (g_flShot[owner] > 0.0 && (g_flLoading == 0.0 || gap < g_flLoading))
	{
		g_flLoading = gap;
	}
	g_flShot[owner] = GetGameTime();
}

void Widen(float range[2], float value, bool first)
{
	range[0] = first || value < range[0] ? value : range[0];
	range[1] = first || value > range[1] ? value : range[1];
}

public void Event_Spawn(Event event, const char[] name, bool dontBroadcast)
{
	int client = GetClientOfUserId(event.GetInt("userid"));
	g_flShot[client] = 0.0; // a new tank comes loaded
	g_flTankSince[client] = 0.0;
}

public void Event_Hurt(Event event, const char[] name, bool dontBroadcast)
{
	int client = GetClientOfUserId(event.GetInt("userid")), attacker = GetClientOfUserId(event.GetInt("attacker"));
	int damage = event.GetInt("damageamount");
	if (attacker == 0)
	{
		g_iFallHurt[client] += damage;
	}
	else if (g_bBattle && attacker != client)
	{
		g_iHits++;
		g_iHurt += damage;
		g_iHardest = damage > g_iHardest ? damage : g_iHardest;
	}
}

public void Event_Death(Event event, const char[] name, bool dontBroadcast)
{
	int client = GetClientOfUserId(event.GetInt("userid")), attacker = GetClientOfUserId(event.GetInt("attacker"));
	g_flDied[client] = GetGameTime();
	if (!g_bBattle || attacker == 0 || GetClientTeam(attacker) == GetClientTeam(client))
	{
		return;
	}
	g_iWrecks[GetClientTeam(attacker)]++;
	char weapon[48];
	event.GetString("weapon_logclassname", weapon, sizeof(weapon));
	if (StrContains(weapon, "rocket", false) != -1)
	{
		g_iByShell++;
	}
	else
	{
		LogMessage("Tanks test: a wreck by %s", weapon);
	}
}

public void Event_Win(Event event, const char[] name, bool dontBroadcast)
{
	if (!g_bBattle)
	{
		return;
	}
	g_bBattle = false;
	int team = event.GetInt("team"), drove = 0;
	float furthest = 0.0;
	for (int client = 1; client <= MaxClients; client++)
	{
		drove += g_flDriven[client] >= 500.0 ? 1 : 0;
		furthest = g_flDriven[client] > furthest ? g_flDriven[client] : furthest;
	}
	LogMessage("Tanks test: drove: %d tanks 500 units or more, the furthest %.0f, top speed %.0f, %d of %d samples too fast, tracks turned in %d of %d.",
		drove, furthest, g_flTopSpeed, g_iTooFast, g_iSamples, g_iRolling, g_iMoving);
	LogMessage("Tanks test: shot: %d shells, speed %.0f to %.0f, damage %.0f to %.0f, loading %.2f seconds at least, %d hits of %d damage on average and %d at most.",
		g_iShells, g_flShellSpeed[0], g_flShellSpeed[1], g_flShellDamage[0], g_flShellDamage[1], g_flLoading, g_iHits,
		g_iHits ? g_iHurt / g_iHits : 0, g_iHardest);
	LogMessage("Tanks test: won: team %d with %d wrecks to %d, %d of %d by a shell, after %.0f seconds, reason %d.", team,
		g_iWrecks[team == BLU ? BLU : RED], g_iWrecks[team == BLU ? RED : BLU], g_iByShell, g_iWrecks[RED] + g_iWrecks[BLU],
		GetGameTime() - g_flBegan, event.GetInt("winreason"));
	CreateTimer(1.0, Timer_Won);
}

public Action Timer_Won(Handle timer)
{
	Back("after the win");
	return Plugin_Stop;
}

public void Event_Start(Event event, const char[] name, bool dontBroadcast)
{
	CreateTimer(2.0, Timer_Started); // before the bots may drive
}

public Action Timer_Started(Handle timer)
{
	Count("at the round start");
	return Plugin_Stop;
}
