// spy-disguise-test.sp: a dance on a player with a skin (titantf/titan#2075), and what is over a hidden body.

#define FX_HIDDEN 6
#define TANK_MODEL "models/bots/boss_bot/boss_tank.mdl"
#define TAIL_MODEL "models/titan/fox_tail/fox_tail.mdl"

int g_iTank = INVALID_ENT_REFERENCE;

void Dance_Commands()
{
	RegServerCmd("dsg_dance", Command_Dance);
	RegServerCmd("dsg_dance_end", Command_DanceEnd);
	RegServerCmd("dsg_class", Command_Class);
	RegServerCmd("dsg_resupply", Command_Resupply);
	RegServerCmd("dsg_fade", Command_Fade);
	RegServerCmd("dsg_body", Command_Body);
	RegServerCmd("dsg_model", Command_Model);
}

Action Command_Dance(int args)
{
	FakeClientCommand(g_iBot[Who(1)], "sm_smug");
	return Plugin_Handled;
}

Action Command_DanceEnd(int args)
{
	TF2_RemoveCondition(g_iBot[Who(1)], TFCond_Taunting);
	return Plugin_Handled;
}

/** dsg_class <who> <class>: another class in the spawn room, a new life without a death. */
Action Command_Class(int args)
{
	int bot = g_iBot[Who(1)];
	TF2_SetPlayerClass(bot, view_as<TFClassType>(GetCmdArgInt(2)));
	TF2_RespawnPlayer(bot);
	return Plugin_Handled;
}

Action Command_Resupply(int args)
{
	TF2_RegeneratePlayer(g_iBot[Who(1)]);
	return Plugin_Handled;
}

/** dsg_fade <who> [tank|untank]: hides the body, with nothing over it or with what titan-tanks puts there. */
Action Command_Fade(int args)
{
	int bot = g_iBot[Who(1)];
	char how[16];
	GetCmdArg(2, how, sizeof(how));
	int tank = EntRefToEntIndex(g_iTank);
	if (tank > MaxClients)
	{
		RemoveEntity(tank);
	}
	if (StrEqual(how, "untank"))
	{
		return Plugin_Handled;
	}
	if (StrEqual(how, "tank"))
	{
		PrecacheModel(TANK_MODEL, true);
		tank = CreateEntityByName("prop_dynamic_override");
		DispatchKeyValue(tank, "model", TANK_MODEL);
		DispatchKeyValue(tank, "solid", "0");
		SetEntPropEnt(tank, Prop_Send, "m_hOwnerEntity", bot);
		DispatchSpawn(tank);
		g_iTank = EntIndexToEntRef(tank);
	}
	SetEntProp(bot, Prop_Send, "m_nRenderFX", FX_HIDDEN);
	return Plugin_Handled;
}

/**
 * dsg_body <who> skin|dance|plain|covered|tail|gone <name>: what stands there. skin: the body is hidden and the robot
 * is over it. dance: the body is the dance's model. plain: the class's own body. covered: hidden, whatever is over it.
 * tail: the class's own body with the Fox Tail on its bones. gone: no skin and no tail, also on a dead player.
 */
Action Command_Body(int args)
{
	int who = Who(1), bot = g_iBot[who];
	char what[16], name[64], custom[PLATFORM_MAX_PATH];
	GetCmdArg(2, what, sizeof(what));
	GetCmdArg(3, name, sizeof(name));
	GetEntPropString(bot, Prop_Send, "m_iszCustomModel", custom, sizeof(custom));
	bool hidden = GetEntProp(bot, Prop_Send, "m_nRenderFX") == FX_HIDDEN;
	int alpha, none, robots = 0, tails = 0, worn = -1;
	GetEntityRenderColor(bot, none, none, none, alpha);
	int robot = PrecacheModel("models/bots/soldier/bot_soldier.mdl", true), tail = PrecacheModel(TAIL_MODEL, true);
	while ((worn = FindEntityByClassname(worn, "tf_wearable")) != -1)
	{
		int shown = GetEntPropEnt(worn, Prop_Send, "m_hOwnerEntity") == bot ? GetEntProp(worn, Prop_Send, "m_nModelIndexOverrides", _, 0) : 0;
		robots += shown == robot ? 1 : 0;
		// 1 is EF_BONEMERGE: on the bones of the player it is attached to.
		tails += shown == tail && GetEntPropEnt(worn, Prop_Send, "moveparent") == bot && (GetEntProp(worn, Prop_Send, "m_fEffects") & 1) != 0 ? 1 : 0;
	}
	bool drawn = IsPlayerAlive(bot) && GetEntityRenderMode(bot) != RENDER_NONE && alpha == 255, good;
	switch (what[0])
	{
		case 's': good = hidden && robots == 1 && custom[0] == '\0';
		case 'd': good = !hidden && drawn && StrEqual(custom, "models/bots/scout/bot_scout.mdl");
		case 'p': good = !hidden && drawn && robots == 0 && tails == 0 && custom[0] == '\0';
		case 't': good = !hidden && drawn && robots == 0 && tails == 1 && custom[0] == '\0';
		case 'g': good = robots == 0 && tails == 0;
		case 'c': good = hidden;
	}
	Judge(good, "%s: %s is %s (class %d, body hidden %d, alpha %d, model \"%s\", %d skins over it, %d tails)", name, g_sWho[who], what,
		TF2_GetPlayerClass(bot), hidden, alpha, custom, robots, tails);
	return Plugin_Handled;
}

/** dsg_model <model>: the game reads the file, makes a thing of it and knows how big it is. */
Action Command_Model(int args)
{
	char model[PLATFORM_MAX_PATH], shown[PLATFORM_MAX_PATH];
	GetCmdArg(1, model, sizeof(model));
	int index = PrecacheModel(model, true), prop = CreateEntityByName("prop_dynamic_override");
	DispatchKeyValue(prop, "model", model);
	DispatchKeyValue(prop, "solid", "0");
	TeleportEntity(prop, g_vStand[Who_Spy], NULL_VECTOR, NULL_VECTOR);
	bool spawned = DispatchSpawn(prop) && IsValidEntity(prop);
	float mins[3], maxs[3];
	if (spawned)
	{
		GetEntPropString(prop, Prop_Data, "m_ModelName", shown, sizeof(shown));
		GetEntPropVector(prop, Prop_Send, "m_vecMins", mins);
		GetEntPropVector(prop, Prop_Send, "m_vecMaxs", maxs);
		RemoveEntity(prop);
	}
	float size[3];
	SubtractVectors(maxs, mins, size);
	Judge(index > 0 && spawned && StrEqual(shown, model) && size[0] > 5.0 && size[1] > 5.0 && size[2] > 5.0 && GetVectorLength(size) < 200.0,
		"the game reads \"%s\": index %d, spawned %d, size %.1f %.1f %.1f, from %.1f %.1f %.1f", shown, index, spawned, size[0], size[1], size[2],
		mins[0], mins[1], mins[2]);
	return Plugin_Handled;
}
