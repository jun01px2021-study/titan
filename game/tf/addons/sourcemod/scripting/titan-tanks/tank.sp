// titan-tanks: a player becomes a tank and gets out of it again. Tank_Make and Tank_Remove are the only two ways.

#define TANK_WRECK_FX "ExplosionCore_buildings"
#define TANK_WRECK_SOUND "mvm/giant_soldier/giant_soldier_explode.wav"
#define TANK_NO_ENTITY 4095 // TFParticleEffect at a place, not on an entity

static int s_iCamera[MAXPLAYERS + 1]; // m_nForceTauntCam before
static int s_iWreckFx = INVALID_STRING_INDEX;

void Tank_Precache()
{
	Look_Precache();
	Cannon_Precache();
	PrecacheSound(TANK_WRECK_SOUND, true);
	int table = FindStringTable("ParticleEffectNames");
	s_iWreckFx = table == INVALID_STRING_TABLE ? INVALID_STRING_INDEX : FindStringIndex(table, TANK_WRECK_FX);
}

/** A whole tank for a player who plays and is alive (Tanks_Plays). */
void Tank_Make(int client)
{
	if (g_bTank[client])
	{
		return;
	}
	g_bTank[client] = true;
	SDKHook(client, SDKHook_GetMaxHealth, Tank_OnMaxHealth);
	SDKHook(client, SDKHook_OnTakeDamage, Tank_OnHurt);
	SDKHook(client, SDKHook_PreThink, Tank_OnThink);
	TF2_RemovePlayerDisguise(client);
	s_iCamera[client] = GetEntProp(client, Prop_Send, "m_nForceTauntCam");
	Tank_Camera(client, 1);
	Look_Make(client);
	Tank_Strip(client);
	SetEntityHealth(client, g_cvHealth.IntValue);
	Cannon_Load(client);
}

/** Undoes all of Tank_Make. `giveBack`: he lives on as his class, with its weapons and speed. */
void Tank_Remove(int client, bool giveBack)
{
	Look_Remove(client); // first, and always: the entities go even when the rest does not apply
	if (!g_bTank[client])
	{
		return;
	}
	g_bTank[client] = false;
	Look_ShowHidden(client);
	if (!IsClientInGame(client))
	{
		return;
	}
	SDKUnhook(client, SDKHook_GetMaxHealth, Tank_OnMaxHealth);
	SDKUnhook(client, SDKHook_OnTakeDamage, Tank_OnHurt);
	SDKUnhook(client, SDKHook_PreThink, Tank_OnThink);
	Tank_Camera(client, s_iCamera[client]);
	SetEntPropFloat(client, Prop_Send, "m_flNextAttack", GetGameTime());
	if (!giveBack || !Tanks_Plays(client))
	{
		return;
	}
	int health = Rules_HealthAfter(GetClientHealth(client), g_cvHealth.IntValue, Rules_ClassHealth(view_as<int>(TF2_GetPlayerClass(client))));
	TF2_RegeneratePlayer(client);
	SetEntityHealth(client, health);
	TF2_AddCondition(client, TFCond_SpeedBuffAlly, 0.01); // TF2 works out the move speed again
}

/** A wreck: the explosion that everybody sees, before the tank goes. */
void Tank_Explode(int client)
{
	float at[3];
	GetClientAbsOrigin(client, at);
	at[2] += RULES_BODY_MIDDLE;
	EmitAmbientSound(TANK_WRECK_SOUND, at, SOUND_FROM_WORLD, SNDLEVEL_GUNFIRE);
	if (s_iWreckFx == INVALID_STRING_INDEX)
	{
		return;
	}
	float zero[3];
	TE_Start("TFParticleEffect");
	TE_WriteFloat("m_vecOrigin[0]", at[0]);
	TE_WriteFloat("m_vecOrigin[1]", at[1]);
	TE_WriteFloat("m_vecOrigin[2]", at[2]);
	TE_WriteFloat("m_vecStart[0]", at[0]);
	TE_WriteFloat("m_vecStart[1]", at[1]);
	TE_WriteFloat("m_vecStart[2]", at[2]);
	TE_WriteVector("m_vecAngles", zero);
	TE_WriteNum("m_iParticleSystemIndex", s_iWreckFx);
	TE_WriteNum("entindex", TANK_NO_ENTITY);
	TE_WriteNum("m_iAttachType", 2); // PATTACH_CUSTOMORIGIN
	TE_WriteNum("m_iAttachmentPointIndex", 0);
	TE_WriteNum("m_bResetParticles", 0);
	TE_WriteNum("m_bCustomColors", 0);
	TE_WriteNum("m_bControlPoint1", 0);
	TE_SendToAllInRange(at, RangeType_Visibility);
}

/** Only the melee weapon stays, not drawn and never swung: TF2 needs every living player to hold something. */
void Tank_Strip(int client)
{
	for (int slot = 0; slot <= 5; slot++)
	{
		if (slot != TFWeaponSlot_Melee && GetPlayerWeaponSlot(client, slot) != -1)
		{
			TF2_RemoveWeaponSlot(client, slot);
		}
	}
	int shield = -1; // worn, so in no slot: it would let the tank charge
	while (TF2_GetPlayerClass(client) == TFClass_DemoMan && (shield = FindEntityByClassname(shield, "tf_wearable_demoshield")) != -1)
	{
		if (GetEntPropEnt(shield, Prop_Send, "m_hOwnerEntity") == client)
		{
			TF2_RemoveWearable(client, shield);
			break;
		}
	}
	int melee = GetPlayerWeaponSlot(client, TFWeaponSlot_Melee);
	if (melee == -1)
	{
		return;
	}
	if (GetEntPropEnt(client, Prop_Send, "m_hActiveWeapon") != melee)
	{
		Titan_SwitchToSlot(client, TFWeaponSlot_Melee);
	}
	Look_Hide(client, melee);
}

/** From the tick: what another plugin or the game gave or took meanwhile. */
void Tank_Check(int client)
{
	Tank_Strip(client);
	if (!Look_IsWhole(client))
	{
		Look_Make(client);
	}
}

static void Tank_Camera(int client, int on)
{
	SetVariantInt(on);
	AcceptEntityInput(client, "SetForcedTauntCam");
}

public Action Tank_OnMaxHealth(int client, int &maxhealth)
{
	maxhealth = g_cvHealth.IntValue;
	return Plugin_Changed;
}

/** No falls, no shoves: a tank is heavy. Its own blast hurts it half. */
public Action Tank_OnHurt(int victim, int &attacker, int &inflictor, float &damage, int &damagetype, int &weapon,
	float damageForce[3], float damagePosition[3], int damagecustom)
{
	if ((damagetype & DMG_FALL) != 0 && inflictor <= 0)
	{
		return Plugin_Handled;
	}
	damagetype |= DMG_PREVENT_PHYSICS_FORCE;
	if (attacker == victim)
	{
		damage *= RULES_OWN_DAMAGE;
	}
	return Plugin_Changed;
}

/** Before each of his moves: slow, no jump, no melee swing, and the attack key is the cannon. */
public void Tank_OnThink(int client)
{
	if (!IsPlayerAlive(client))
	{
		return;
	}
	// TF2 sets 1 while a round has not begun: that stays.
	if (GetEntPropFloat(client, Prop_Send, "m_flMaxspeed") > 1.5)
	{
		SetEntPropFloat(client, Prop_Send, "m_flMaxspeed", TANKS_SPEED);
	}
	SetEntPropFloat(client, Prop_Send, "m_flNextAttack", GetGameTime() + 1.0);
	int buttons = GetClientButtons(client);
	if ((buttons & IN_JUMP) != 0 && HasEntProp(client, Prop_Data, "m_nOldButtons"))
	{
		// As if the key was down already: TF2 jumps only on a new press.
		SetEntProp(client, Prop_Data, "m_nOldButtons", GetEntProp(client, Prop_Data, "m_nOldButtons") | IN_JUMP);
	}
	if ((buttons & IN_ATTACK) != 0 && g_bLive && !IsFakeClient(client))
	{
		Cannon_Trigger(client);
	}
}
