// titan-consumables: the body of a player boss (#1229): the model and size, the
// attributes, the weapons, and the damage it takes. playerboss.sp owns the
// state (g_PBoss...) and calls everything here only for the boss.

#define PLAYERBOSS_DRESS 0.3      // after TF2 and the loadout plugins gave their weapons
#define PLAYERBOSS_HIT_CAP 150.0  // one hit, the limit of the eggs' bosses
#define PLAYERBOSS_BACKSTAB 0.1   // a backstab may take this part of the full health

/** Attributes of a boss: 252 and 329 less knockback and airblast, 69 and 109 no healing from Medics and packs, 400 no Intelligence. */
static const int s_iBossAttribs[] = { 252, 329, 69, 109, 400 };
static const float s_flBossAttribs[] = { 0.4, 0.4, 0.0, 0.0, 1.0 };

/* ---------------------------------- look ---------------------------------- */

void PlayerBoss_SetAttributes(int client, bool on)
{
	if (!g_bAttrib)
	{
		return;
	}
	for (int i = 0; i < sizeof(s_iBossAttribs); i++)
	{
		if (on)
		{
			TF2Attrib_SetByDefIndex(client, s_iBossAttribs[i], s_flBossAttribs[i]);
		}
		else
		{
			TF2Attrib_RemoveByDefIndex(client, s_iBossAttribs[i]);
		}
	}
	if (on)
	{
		TF2Attrib_SetByDefIndex(client, 107, g_flPBossSpeed[g_iPBossRow]);
	}
	else
	{
		TF2Attrib_RemoveByDefIndex(client, 107);
	}
	if (IsPlayerAlive(client))
	{
		TF2_AddCondition(client, TFCond_SpeedBuffAlly, 0.01); // TF2 works out the speed again
	}
}

void PlayerBoss_SetModel(int client, const char[] model)
{
	SetVariantString(model);
	AcceptEntityInput(client, "SetCustomModel");
	SetEntProp(client, Prop_Send, "m_bUseClassAnimations", model[0] != '\0');
}

/** The boss's model and size, put back when another plugin changed them. */
void PlayerBoss_KeepLook(int client)
{
	char model[PLATFORM_MAX_PATH];
	GetEntPropString(client, Prop_Send, "m_iszCustomModel", model, sizeof(model));
	if (!StrEqual(model, g_sPBossModel, false))
	{
		PlayerBoss_SetModel(client, g_sPBossModel);
	}
	if (FloatAbs(GetEntPropFloat(client, Prop_Send, "m_flModelScale") - g_flPBossScale[g_iPBossRow]) > 0.01)
	{
		Giant_SetScale(client, g_flPBossScale[g_iPBossRow]);
	}
	if (GetEntProp(client, Prop_Send, "m_nRenderFX") != 0)
	{
		SetEntProp(client, Prop_Send, "m_nRenderFX", 0); // a player skin hides the body under it
	}
}

void PlayerBoss_DressSoon()
{
	CreateTimer(PLAYERBOSS_DRESS, Timer_PlayerBossDress, ++g_iPBossDress, TIMER_FLAG_NO_MAPCHANGE);
}

public Action Timer_PlayerBossDress(Handle timer, int serial)
{
	int client = g_iPBossClient;
	if (serial != g_iPBossDress || !PlayerBoss_IsOn(client) || !IsPlayerAlive(client) || TF2_GetPlayerClass(client) != g_PBossClass)
	{
		return Plugin_Stop;
	}
	if (g_iPBossSlot != 0)
	{
		TitanLegends_DressPlayer(client, g_iPBossSlot); // false = asleep since: the class's own weapons stay
	}
	else
	{
		TitanLegends_ArmPlayer(client, g_iPBossMelee[g_iPBossRow]);
		int melee = GetPlayerWeaponSlot(client, 2);
		if (melee > MaxClients && g_bAttrib)
		{
			TF2Attrib_SetByDefIndex(melee, 2, 2.0);   // damage
			TF2Attrib_SetByDefIndex(melee, 264, 1.4); // reach
		}
		if (melee > MaxClients && g_iPBossRow == 1)
		{
			SetEntityRenderMode(melee, RENDER_NONE); // Merasmus holds his own staff
		}
	}
	PlayerBoss_KeepLook(client);
	return Plugin_Stop;
}

/* --------------------------------- health --------------------------------- */

public Action PlayerBoss_OnMaxHealth(int client, int &maxhealth)
{
	if (!PlayerBoss_IsOn(client))
	{
		return Plugin_Continue;
	}
	maxhealth = g_iPBossMax;
	return Plugin_Changed;
}

public Action PlayerBoss_OnHurt(int victim, int &attacker, int &inflictor, float &damage, int &damagetype, int &weapon,
	float damageForce[3], float damagePosition[3], int damagecustom)
{
	if (!PlayerBoss_IsOn(victim))
	{
		return Plugin_Continue;
	}
	if ((damagetype & DMG_FALL) && inflictor <= 0)
	{
		return Plugin_Handled;
	}
	if (attacker < 1 || attacker > MaxClients || attacker == victim || (damagetype & DMG_CRUSH))
	{
		return Plugin_Continue; // the map, the boss itself, and a telefrag keep their damage
	}
	float cap = PLAYERBOSS_HIT_CAP;
	if (damagecustom == TF_CUSTOM_BACKSTAB && float(g_iPBossMax) * PLAYERBOSS_BACKSTAB > cap)
	{
		cap = float(g_iPBossMax) * PLAYERBOSS_BACKSTAB;
	}
	if (damage <= cap)
	{
		return Plugin_Continue;
	}
	damage = cap;
	return Plugin_Changed;
}
