// titan-cosmetics: the statue skins on bots, for the server log (titantf/titan#1346, #1487, #1677).
// `sm_golden_check`, `sm_ice_check` and `sm_silver_check` (server console, skin_statue.sp) put the skin and a
// hat on the living bots for 3 seconds, log what they wear, take it off and look that hats and weapons are
// normal again.

#define SKIN_STATUE_CHECK_SECONDS 3.0
/** Into the check the bots taunt: after the look at one second, and still at it when the skin comes off. */
#define SKIN_STATUE_CHECK_TAUNT 1.5
/** Ghastly Gibus, a hat of every class: bots wear none. */
#define SKIN_STATUE_TEST_HAT 116

static int s_iTestHat[MAXPLAYERS + 1] = { INVALID_ENT_REFERENCE, ... };

void SkinStatueCheck_Reset(int client)
{
	s_iTestHat[client] = INVALID_ENT_REFERENCE;
}

/** Bots wear no cosmetics: gives one a hat for a check. */
void SkinStatue_TestHat(int client)
{
	int hats = 0;
	SkinCovers_Count(client, STATUE_GOLD, hats);
	if (hats == 0)
	{
		int hat = SkinApply_GiveItem(client, SKIN_STATUE_TEST_HAT);
		s_iTestHat[client] = hat != -1 ? EntIndexToEntRef(hat) : INVALID_ENT_REFERENCE;
	}
}

public Action Command_SkinStatueCheck(int args)
{
	char command[32];
	GetCmdArg(0, command, sizeof(command));
	int kind = StrEqual(command, "sm_ice_check", false) ? STATUE_ICE : StrEqual(command, "sm_silver_check", false) ? STATUE_SILVER : STATUE_GOLD;
	int put = 0;
	for (int client = 1; client <= MaxClients; client++)
	{
		if (!IsClientInGame(client) || !IsFakeClient(client) || !SkinApply_Allowed(client))
		{
			continue;
		}
		if (TF2_GetPlayerClass(client) == TFClass_Spy)
		{
			// A bot Spy disguises and cloaks on its own, which would hide the skin.
			TF2_RemovePlayerDisguise(client);
			TF2_RemoveCondition(client, TFCond_Cloaked);
		}
		if (SkinApply_SpyHides(client) || g_eSkinMode[client] != SkinMode_None || SkinApply_ForeignModel(client))
		{
			continue;
		}
		SkinStatue_TestHat(client);
		if (kind == STATUE_GOLD && SkinStock_On() && TF2_GetPlayerClass(client) == TFClass_Sniper)
		{
			// The one weapon bots carry whose gold is skin 2 and 3 (skin_stock.sp).
			FakeClientCommand(client, "use tf_weapon_smg");
		}
		SkinStatue_LogAgain(client);
		strcopy(g_sSkinLive[client], SKIN_VALUE_MAX, g_sStatueSkin[kind]);
		SkinApply_Put(client);
		CreateTimer(SKIN_STATUE_CHECK_TAUNT, Timer_SkinTauntTest, GetClientUserId(client), TIMER_FLAG_NO_MAPCHANGE);
		CreateTimer(SKIN_STATUE_CHECK_SECONDS, Timer_SkinStatueCheckOff, GetClientUserId(client), TIMER_FLAG_NO_MAPCHANGE);
		put++;
	}
	LogMessage("%s skin check: on %d living bots for %.0f seconds.", g_sStatueSkin[kind], put, SKIN_STATUE_CHECK_SECONDS);
	return Plugin_Handled;
}

/** End of the check: off and on again, then with nobody playing the bot dies too, to see its statue ragdoll. */
public Action Timer_SkinStatueCheckOff(Handle timer, int userid)
{
	int client = GetClientOfUserId(userid);
	if (client == 0 || !IsClientInGame(client))
	{
		return Plugin_Stop;
	}
	if (IsPlayerAlive(client) && SkinApply_LeavesStatue(client))
	{
		int kind = SkinStatue_Kind(client);
		SkinApply_Remove(client);
		LogMessage("%s skin: off a bot, %s: class model visible %s, hats normal %s, weapons normal %s.", g_sStatueSkin[kind], g_sClassNames[Skin_ClassIndex(client)],
			GetEntProp(client, Prop_Send, "m_nRenderFX") == 0 ? "yes" : "no", SkinCovers_Clean(client) ? "yes" : "no",
			SkinWeapons_Clean(client) ? "yes" : "no");
		SkinApply_Put(client);
	}
	bool empty = true;
	for (int other = 1; other <= MaxClients && empty; other++)
	{
		empty = !Cosmetics_IsHuman(other);
	}
	if (empty && IsPlayerAlive(client))
	{
		ForcePlayerSuicide(client);
		CreateTimer(1.0, Timer_SkinStatueCheckEnd, userid, TIMER_FLAG_NO_MAPCHANGE);
		return Plugin_Stop;
	}
	return Timer_SkinStatueCheckEnd(timer, userid);
}

public Action Timer_SkinStatueCheckEnd(Handle timer, int userid)
{
	int client = GetClientOfUserId(userid);
	if (client != 0 && IsClientInGame(client))
	{
		g_sSkinLive[client][0] = '\0';
		SkinApply_Remove(client);
		int hat = EntRefToEntIndex(s_iTestHat[client]);
		s_iTestHat[client] = INVALID_ENT_REFERENCE;
		if (hat > MaxClients && IsValidEntity(hat) && GetEntPropEnt(hat, Prop_Send, "m_hOwnerEntity") == client)
		{
			TF2_RemoveWearable(client, hat);
		}
	}
	return Plugin_Stop;
}
