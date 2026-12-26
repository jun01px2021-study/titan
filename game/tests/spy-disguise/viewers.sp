// spy-disguise-test.sp: who gets the skin of a player, and who the class model instead (titantf/titan#2074).

void Viewer_Commands()
{
	RegServerCmd("dsg_files", Command_Files);
	RegServerCmd("dsg_sees", Command_Sees);
}

/** dsg_files <who> 0|1: their game has our files, or not. */
Action Command_Files(int args)
{
	Function set = Find(4, "Test_Files");
	if (set == INVALID_FUNCTION)
	{
		Judge(false, "titan-cosmetics does not run");
		return Plugin_Handled;
	}
	Call_StartFunction(PluginOf(4), set);
	Call_PushCell(g_iBot[Who(1)]);
	Call_PushCell(GetCmdArgInt(2) != 0);
	Call_Finish();
	return Plugin_Handled;
}

/**
 * dsg_sees <who> <viewer> skin|stand|nostand|plain|bare <name>: what the engine sends to the viewer. skin: the skin and not
 * the class model that stands in for it. stand: that class model and not the skin. nostand: no class model, whatever
 * else. plain: neither is there, and the body itself shows. bare: the body itself, and not the tail that is on it.
 */
Action Command_Sees(int args)
{
	int who = Who(1), viewer = Who(2), skin = -1, stand = -1;
	char what[16], name[64], model[PLATFORM_MAX_PATH];
	GetCmdArg(3, what, sizeof(what));
	GetCmdArg(4, name, sizeof(name));
	Call_StartFunction(PluginOf(4), Find(4, "Test_Skin"));
	Call_PushCell(g_iBot[who]);
	Call_PushCellRef(skin);
	Call_PushCellRef(stand);
	Call_Finish();
	bool hidden = GetEntProp(g_iBot[who], Prop_Send, "m_nRenderFX") == FX_HIDDEN;
	bool getsSkin = InSnapshot(viewer, skin), getsStand = InSnapshot(viewer, stand), good;
	if (stand > MaxClients)
	{
		GetEntPropString(stand, Prop_Data, "m_ModelName", model, sizeof(model));
	}
	if (StrEqual(what, "skin"))
	{
		good = getsSkin && !getsStand;
	}
	else if (StrEqual(what, "stand"))
	{
		good = hidden && getsStand && !getsSkin && StrEqual(model, "models/player/soldier.mdl");
	}
	else if (StrEqual(what, "nostand"))
	{
		good = !getsStand;
	}
	else if (StrEqual(what, "bare"))
	{
		good = !hidden && skin > MaxClients && !getsSkin && !getsStand;
	}
	else
	{
		good = !hidden && skin <= MaxClients && stand <= MaxClients;
	}
	Judge(good, "%s: the %s sees %s of the %s (skin %d sent %d, class model %d \"%s\" sent %d, body hidden %d)", name, g_sWho[viewer], what,
		g_sWho[who], skin, getsSkin, stand, model, getsStand, hidden);
	return Plugin_Handled;
}
