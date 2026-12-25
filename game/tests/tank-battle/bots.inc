// Tank battle test: what the bots do and what happens to them.

/** tt_still 1: bots do nothing; 0: they play. */
public Action Command_Still(int args)
{
	g_bStill = GetCmdArgInt(1) != 0;
	return Plugin_Handled;
}

public Action OnPlayerRunCmd(int client, int &buttons, int &impulse, float vel[3], float angles[3], int &weapon)
{
	if (!IsPlayerAlive(client))
	{
		return Plugin_Continue;
	}
	float height = Height(client);
	if (height > g_flTop[client])
	{
		g_flTop[client] = height;
	}
	bool jumps = GetGameTime() < g_flJumpUntil[client];
	if (!g_bStill && !jumps)
	{
		return Plugin_Continue;
	}
	buttons = jumps ? IN_JUMP : 0;
	impulse = 0;
	weapon = 0;
	vel[0] = 0.0;
	vel[1] = 0.0;
	vel[2] = 0.0;
	return Plugin_Changed;
}

/** tt_jump <class>: he presses jump; how high did he get? */
public Action Command_Jump(int args)
{
	int client = Bot();
	if (client)
	{
		g_flFrom[client] = Height(client);
		g_flTop[client] = g_flFrom[client];
		g_flJumpUntil[client] = GetGameTime() + 0.3;
		CreateTimer(1.2, Timer_Jumped, client);
	}
	return Plugin_Handled;
}

public Action Timer_Jumped(Handle timer, int client)
{
	LogMessage("Tanks test: jump: rose %.0f units.", g_flTop[client] - g_flFrom[client]);
	return Plugin_Stop;
}

/** tt_drop <class>: he falls from high up onto the health or ammo kit with the most air above it. */
public Action Command_Drop(int args)
{
	static const char kits[][] = { "item_healthkit_*", "item_ammopack_*" };
	int client = Bot();
	if (!client)
	{
		return Plugin_Handled;
	}
	float best[3], most = 0.0;
	for (int i = 0; i < sizeof(kits); i++)
	{
		int kit = -1;
		while ((kit = FindEntityByClassname(kit, kits[i])) != -1)
		{
			float low[3], high[3];
			GetEntPropVector(kit, Prop_Data, "m_vecAbsOrigin", low);
			low[2] += 20.0;
			high = low;
			high[2] += 700.0;
			TR_TraceHullFilter(low, high, { -24.0, -24.0, 0.0 }, { 24.0, 24.0, 82.0 }, MASK_PLAYERSOLID, Trace_World);
			if (TR_StartSolid())
			{
				continue;
			}
			TR_GetEndPosition(high);
			if (high[2] - low[2] > most)
			{
				most = high[2] - low[2];
				best = high;
				best[2] -= 2.0;
			}
		}
	}
	g_flFrom[client] = best[2];
	g_iFallHurt[client] = 0;
	TeleportEntity(client, best, NULL_VECTOR, { 0.0, 0.0, 0.0 });
	CreateTimer(3.0, Timer_Dropped, client);
	return Plugin_Handled;
}

public bool Trace_World(int entity, int mask)
{
	return entity == 0;
}

public Action Timer_Dropped(Handle timer, int client)
{
	if (IsClientInGame(client))
	{
		LogMessage("Tanks test: drop: fell %.0f units, hurt %d, stands %d.", g_flFrom[client] - Height(client), g_iFallHurt[client],
			(GetEntityFlags(client) & FL_ONGROUND) != 0);
	}
	return Plugin_Stop;
}

/** tt_taunt <class> */
public Action Command_Taunt(int args)
{
	int client = Bot();
	if (client)
	{
		FakeClientCommand(client, "taunt");
		CreateTimer(0.5, Timer_Taunted, client);
	}
	return Plugin_Handled;
}

public Action Timer_Taunted(Handle timer, int client)
{
	if (IsClientInGame(client))
	{
		LogMessage("Tanks test: taunt: %d.", TF2_IsPlayerInCondition(client, TFCond_Taunting));
	}
	return Plugin_Stop;
}

/** tt_health <class> <health> */
public Action Command_Health(int args)
{
	int client = Bot();
	if (client)
	{
		SetEntityHealth(client, GetCmdArgInt(2));
	}
	return Plugin_Handled;
}

/** tt_supply: every RED bot at once, as at a resupply locker. */
public Action Command_Supply(int args)
{
	for (int client = 1; client <= MaxClients; client++)
	{
		if (Plays(client) && GetClientTeam(client) == RED)
		{
			TF2_RegeneratePlayer(client);
		}
	}
	return Plugin_Handled;
}

/** tt_respawn: everybody. */
public Action Command_Respawn(int args)
{
	for (int client = 1; client <= MaxClients; client++)
	{
		if (IsClientInGame(client) && !IsClientSourceTV(client) && GetClientTeam(client) >= RED)
		{
			TF2_RespawnPlayer(client);
		}
	}
	return Plugin_Handled;
}

/** tt_kick <class>: of BLU. */
public Action Command_Kick(int args)
{
	int client = Bot(BLU);
	if (client)
	{
		KickClient(client);
	}
	return Plugin_Handled;
}

/** tt_hats: a made-up hat for each RED bot, as bots have no TF2 backpack. */
public Action Command_Hats(int args)
{
	int hats = 0;
	for (int client = 1; client <= MaxClients; client++)
	{
		if (!Plays(client) || GetClientTeam(client) != RED)
		{
			continue;
		}
		int item = CreateEntityByName("tf_wearable");
		SetEntProp(item, Prop_Send, "m_iItemDefinitionIndex", HAT_ITEM);
		SetEntProp(item, Prop_Send, "m_bInitialized", 1);
		SetEntProp(item, Prop_Send, "m_iEntityQuality", 6);
		SetEntProp(item, Prop_Send, "m_iEntityLevel", 1);
		DispatchSpawn(item);
		SDKCall(g_hEquip, client, item);
		SetEntProp(item, Prop_Send, "m_bValidatedAttachedEntity", 1);
		hats++;
	}
	LogMessage("Tanks test: hats: %d.", hats);
	return Plugin_Handled;
}

/** tt_building: a Dispenser of the Engineer, beside him. */
public Action Command_Building(int args)
{
	for (int client = 1; client <= MaxClients; client++)
	{
		if (Plays(client) && GetClientTeam(client) == RED && TF2_GetPlayerClass(client) == TFClass_Engineer)
		{
			float pos[3];
			GetClientAbsOrigin(client, pos);
			pos[0] += 60.0;
			int building = CreateEntityByName("obj_dispenser");
			TeleportEntity(building, pos, NULL_VECTOR, NULL_VECTOR);
			SetEntProp(building, Prop_Send, "m_iTeamNum", RED);
			DispatchSpawn(building);
			AcceptEntityInput(building, "SetBuilder", client);
			SetEntPropEnt(building, Prop_Send, "m_hBuilder", client);
			break;
		}
	}
	return Plugin_Handled;
}
