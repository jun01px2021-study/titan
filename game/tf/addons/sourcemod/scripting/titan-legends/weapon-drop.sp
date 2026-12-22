// titan-legends: the legend's signature weapon (#863). When the legend robot
// dies, its signature weapon drops where it fell: the first weapon of its
// loadout that a player holds (not a shield, builder, sapper or PDA;
// weapon-pure.sp), or for The Larper (#973) the rocket launcher it fought with
// (it rolls one at each spawn). The drop is the weapon's own model at the size
// it had on the legend (#1422), turning and glowing, with a marker over it and a chat line. The first human of the
// legend's class, on either team, who walks over it takes it with the
// legend's boosted stats (weapon-hold.sp). A drop nobody takes vanishes after
// LEGEND_WEAPON_LIFETIME; a round or wave end clears it.
// Server side only: a stock weapon entity with item attributes (tf2attributes,
// like the legend's own loadout), a prop with the stock model, a tf_glow and
// an annotation event. No client file, command or setting is involved.
// Root-only `sm_legendweapon` makes the same drop in front of a player for a
// test (no fight, kill or reward).

native bool TF2Econ_GetItemDefinitionString(int defindex, const char[] key, char[] buffer, int maxlen, const char[] defaultValue = "");

#define WEAPONDROP_TICK          0.1
#define WEAPONDROP_GLOW          "255 200 40 255"
#define WEAPONDROP_ANNOTATION_ID 86300

/* The weapon lying on the ground (one at a time; a new one replaces it). */
static bool s_bDrop;
static int s_iDropGen;
static int s_iDropProp = INVALID_ENT_REFERENCE;
static int s_iDropGlow = INVALID_ENT_REFERENCE;
static int s_iDropDefindex;
static int s_iDropClass;
static int s_iDropPower;
static float s_fDropExpires;
static int s_iDropAngle;
/* Its size, and how much higher than a normal weapon it floats (#1422). */
static float s_fDropScale;
static float s_fDropLift;
static char s_sDropTitle[128];
static char s_sDropColor[8];

void WeaponDrop_MarkOptional()
{
	MarkNativeAsOptional("TF2Econ_GetItemDefinitionString");
}

void WeaponDrop_Start()
{
	// Pre: runs before Fight_OnPlayerDeath clears the legend's slot (g_iBoss[], g_Boss[]).
	HookEvent("player_death", WeaponDrop_OnPlayerDeath, EventHookMode_Pre);
	HookEvent("teamplay_round_win", WeaponDrop_OnRoundEnd, EventHookMode_PostNoCopy);
	HookEvent("teamplay_round_start", WeaponDrop_OnRoundEnd, EventHookMode_PostNoCopy);
	HookEventEx("mvm_wave_complete", WeaponDrop_OnRoundEnd, EventHookMode_PostNoCopy);
	HookEventEx("mvm_wave_failed", WeaponDrop_OnRoundEnd, EventHookMode_PostNoCopy);
	RegAdminCmd("sm_legendweapon", WeaponDrop_Command, ADMFLAG_CHEATS,
		"sm_legendweapon <legend number 1-7> <player>: drop that awake legend's signature weapon in front of the player (a test; no fight, kill or reward)");
	WeaponHold_Start();
}

void WeaponDrop_Precache()
{
	WeaponHold_Precache();
}

/** Map end: the map change frees the entities and timers. */
void WeaponDrop_Reset()
{
	s_bDrop = false;
	s_iDropGen++;
	s_iDropProp = INVALID_ENT_REFERENCE;
	s_iDropGlow = INVALID_ENT_REFERENCE;
	WeaponHold_Reset();
}

/** Plugin end: the drop goes, holders get their own weapons back. */
void WeaponDrop_Unload()
{
	WeaponDrop_Clear();
	WeaponHold_LoseAll();
}

/**
 * Root admins and the server console: drop an awake legend's signature weapon
 * 150 units in front of a player, the same drop as a legend death, without
 * the death (nothing reaches the fight, its health pool or rewards).
 */
public Action WeaponDrop_Command(int client, int args)
{
	if (args < 2)
	{
		ReplyToCommand(client, "Usage: sm_legendweapon <legend number 1-7> <player>");
		return Plugin_Handled;
	}
	int slot = GetCmdArgInt(1);
	char pattern[64];
	GetCmdArg(2, pattern, sizeof(pattern));
	int target = FindTarget(client, pattern, true, false);
	if (target == -1)
	{
		return Plugin_Handled;
	}
	if (!IsPlayerAlive(target))
	{
		ReplyToCommand(client, "That player is not alive.");
		return Plugin_Handled;
	}
	for (int i = 0; i < g_iLegendCount; i++)
	{
		if (g_Legends[i].slot != slot)
		{
			continue;
		}
		float eyes[3], ahead[3], origin[3];
		GetClientEyeAngles(target, eyes);
		eyes[0] = 0.0;
		GetAngleVectors(eyes, ahead, NULL_VECTOR, NULL_VECTOR);
		GetClientAbsOrigin(target, origin);
		ScaleVector(ahead, 150.0);
		AddVectors(origin, ahead, origin);
		if (!WeaponDrop_FromLegend(origin, g_Legends[i], 0, LEGENDS_MODEL_SCALE))
		{
			ReplyToCommand(client, "That legend has no weapon a player can hold (or tf_econ_data / tf2attributes is missing).");
			return Plugin_Handled;
		}
		LogAction(client, target, "\"%L\" dropped the signature weapon of legend %d in front of \"%L\"", client, slot, target);
		return Plugin_Handled;
	}
	ReplyToCommand(client, "No awake legend has number %d.", slot);
	return Plugin_Handled;
}

/* ------------------------------- the drop ------------------------------- */

public Action WeaponDrop_OnPlayerDeath(Event event, const char[] name, bool dontBroadcast)
{
	int userId = event.GetInt("userid");
	int victim = GetClientOfUserId(userId);
	if (victim == 0)
	{
		return Plugin_Continue;
	}
	bool feign = (event.GetInt("death_flags") & 32) != 0;
	float origin[3];
	GetClientAbsOrigin(victim, origin);
	int slot = Legends_SlotOf(victim);
	if (slot != -1 && userId == g_iBossUserId[slot])
	{
		if (!feign)
		{
			WeaponHold_Remember(origin, 0); // the robot's own dropped weapon
			int live = 0;
			if (Legends_PowerFromKey(g_Boss[slot].power) == LegendPower_Larper)
			{
				live = Titan_GetWeaponIndex(GetPlayerWeaponSlot(victim, 0));
			}
			WeaponDrop_FromLegend(origin, g_Boss[slot], live, GetEntPropFloat(victim, Prop_Send, "m_flModelScale"));
		}
		return Plugin_Continue;
	}
	WeaponHold_OnDeath(victim, origin, feign);
	return Plugin_Continue;
}

/** Drop the legend's signature weapon at `origin`; `live` is a weapon it held to prefer (0 = none), `size` the legend's model scale. */
static bool WeaponDrop_FromLegend(const float origin[3], const Legend legend, int live, float size)
{
	if (!g_bEcon || !g_bAttrib)
	{
		return false;
	}
	int defindex = WeaponDrop_Signature(legend, live);
	char model[PLATFORM_MAX_PATH];
	if (defindex <= 0 || !WeaponDrop_Model(defindex, model, sizeof(model)) || !Titan_CanSpawnEntity())
	{
		return false;
	}
	WeaponDrop_Clear();

	int prop = CreateEntityByName("prop_dynamic_override");
	if (prop <= MaxClients || !IsValidEntity(prop))
	{
		return false;
	}
	PrecacheModel(model);
	char target[48];
	Format(target, sizeof(target), "titan_legend_weapon_%d", prop);
	DispatchKeyValue(prop, "targetname", target);
	DispatchKeyValue(prop, "model", model);
	DispatchKeyValue(prop, "solid", "0");
	DispatchKeyValue(prop, "disableshadows", "1");
	DispatchSpawn(prop);
	s_fDropScale = Titan_GiantWeaponScale(size);
	float height = Titan_SetWeaponSize(prop, s_fDropScale);
	s_fDropLift = height - TITAN_WEAPON_DROP_HEIGHT;
	float pos[3];
	pos[0] = origin[0];
	pos[1] = origin[1];
	pos[2] = origin[2] + height;
	TeleportEntity(prop, pos, NULL_VECTOR, NULL_VECTOR);

	int glow = CreateEntityByName("tf_glow");
	if (glow > MaxClients && IsValidEntity(glow))
	{
		DispatchKeyValue(glow, "target", target);
		DispatchKeyValue(glow, "GlowColor", WEAPONDROP_GLOW);
		DispatchKeyValue(glow, "Mode", "0");
		DispatchSpawn(glow);
		AcceptEntityInput(glow, "Enable");
		s_iDropGlow = EntIndexToEntRef(glow);
	}

	s_bDrop = true;
	s_iDropGen++;
	s_iDropProp = EntIndexToEntRef(prop);
	s_iDropDefindex = defindex;
	s_iDropClass = legend.classType;
	s_iDropPower = Legends_PowerFromKey(legend.power);
	s_fDropExpires = GetGameTime() + LEGEND_WEAPON_LIFETIME;
	s_iDropAngle = 0;
	Legends_Title(legend, s_sDropTitle, sizeof(s_sDropTitle));
	Legends_TeamColor(legend, s_sDropColor, sizeof(s_sDropColor));
	CreateTimer(WEAPONDROP_TICK, Timer_WeaponDropTick, s_iDropGen, TIMER_REPEAT | TIMER_FLAG_NO_MAPCHANGE);

	char className[16];
	LegendWeapon_ClassName(s_iDropClass, className, sizeof(className));
	Titan_PrintPlainAll("\x07%s%s\x01 dropped its signature weapon! The first \x05%s\x01 to grab it fights with the legend's stats.",
		s_sDropColor, s_sDropTitle, className);
	char text[64];
	Format(text, sizeof(text), "Legend weapon (%s)", className);
	WeaponDrop_Annotate(prop, pos, text);
	return true;
}

/** A weapon a player of the legend's class holds in a weapon slot. */
static bool WeaponDrop_Fits(int defindex, int classType)
{
	if (defindex <= 0)
	{
		return false;
	}
	TFClassType cls = view_as<TFClassType>(classType);
	char classname[64];
	return TF2Econ_GetItemClassName(defindex, classname, sizeof(classname))
		&& TF2Econ_TranslateWeaponEntForClass(classname, sizeof(classname), cls)
		&& LegendWeapon_IsHoldable(classname)
		&& Legends_WeaponSlot(classType, TF2Econ_GetItemLoadoutSlot(defindex, cls)) != -1;
}

/** `live` when it fits the class, else the first weapon of the legend's loadout a player holds; 0 for none. */
static int WeaponDrop_Signature(const Legend legend, int live)
{
	if (WeaponDrop_Fits(live, legend.classType))
	{
		return live;
	}
	for (int i = 0; i < legend.weaponCount; i++)
	{
		if (WeaponDrop_Fits(legend.weapons[i], legend.classType))
		{
			return legend.weapons[i];
		}
	}
	return 0;
}

/** The weapon's model on the ground (its world model, else the one it is held with). */
static bool WeaponDrop_Model(int defindex, char[] model, int maxlen)
{
	if (GetFeatureStatus(FeatureType_Native, "TF2Econ_GetItemDefinitionString") != FeatureStatus_Available)
	{
		return false;
	}
	if (TF2Econ_GetItemDefinitionString(defindex, "model_world", model, maxlen) && StrContains(model, ".mdl") != -1)
	{
		return true;
	}
	return TF2Econ_GetItemDefinitionString(defindex, "model_player", model, maxlen) && StrContains(model, ".mdl") != -1;
}

/** A marker over the weapon for everyone, with the distance. */
static void WeaponDrop_Annotate(int prop, const float pos[3], const char[] text)
{
	Event event = CreateEvent("show_annotation");
	if (event == null)
	{
		return;
	}
	int visible = 0;
	for (int client = 1; client <= MaxClients && client < 32; client++)
	{
		if (Legends_IsHuman(client))
		{
			visible |= 1 << client;
		}
	}
	event.SetFloat("worldPosX", pos[0]);
	event.SetFloat("worldPosY", pos[1]);
	event.SetFloat("worldPosZ", pos[2] + 24.0);
	event.SetInt("id", WEAPONDROP_ANNOTATION_ID);
	event.SetInt("follow_entindex", prop);
	event.SetFloat("lifetime", 10.0);
	event.SetInt("visibilityBitfield", visible);
	event.SetBool("show_distance", true);
	event.SetString("text", text);
	event.SetString("play_sound", "misc/null.wav");
	event.Fire();
}

static void WeaponDrop_HideAnnotation()
{
	Event event = CreateEvent("hide_annotation");
	if (event != null)
	{
		event.SetInt("id", WEAPONDROP_ANNOTATION_ID);
		event.Fire();
	}
}

/** The weapon on the ground goes (taken, vanished, round over). */
static void WeaponDrop_Clear()
{
	if (!s_bDrop)
	{
		return;
	}
	s_bDrop = false;
	s_iDropGen++;
	int glow = EntRefToEntIndex(s_iDropGlow);
	if (glow != INVALID_ENT_REFERENCE)
	{
		RemoveEntity(glow);
	}
	int prop = EntRefToEntIndex(s_iDropProp);
	if (prop != INVALID_ENT_REFERENCE)
	{
		RemoveEntity(prop);
	}
	s_iDropGlow = INVALID_ENT_REFERENCE;
	s_iDropProp = INVALID_ENT_REFERENCE;
	WeaponDrop_HideAnnotation();
}

/** The drop turns, vanishes when its time is up, and goes to the first player of its class in range. */
public Action Timer_WeaponDropTick(Handle timer, any gen)
{
	if (!s_bDrop || gen != s_iDropGen)
	{
		return Plugin_Stop;
	}
	int prop = EntRefToEntIndex(s_iDropProp);
	if (prop == INVALID_ENT_REFERENCE)
	{
		WeaponDrop_Clear();
		return Plugin_Stop;
	}
	if (GetGameTime() >= s_fDropExpires)
	{
		Titan_PrintPlainAll("The weapon of \x07%s%s\x01 vanished.", s_sDropColor, s_sDropTitle);
		WeaponDrop_Clear();
		return Plugin_Stop;
	}
	float pos[3], angles[3];
	GetEntPropVector(prop, Prop_Send, "m_vecOrigin", pos);
	s_iDropAngle = (s_iDropAngle + 12) % 360;
	angles[1] = float(s_iDropAngle);
	TeleportEntity(prop, NULL_VECTOR, angles, NULL_VECTOR);
	pos[2] -= s_fDropLift; // a bigger weapon is taken from no further away

	for (int client = 1; client <= MaxClients; client++)
	{
		if (!IsClientInGame(client) || GetClientTeam(client) < 2)
		{
			continue;
		}
		float at[3];
		GetClientAbsOrigin(client, at);
		at[2] += 36.0;
		if (LegendWeapon_CanPick(view_as<int>(TF2_GetPlayerClass(client)), s_iDropClass, IsPlayerAlive(client),
			IsFakeClient(client), WeaponHold_IsHolder(client), GetVectorDistance(pos, at))
			&& WeaponHold_Take(client, s_iDropDefindex, s_iDropClass, s_iDropPower, s_fDropScale, s_sDropTitle, s_sDropColor))
		{
			WeaponDrop_Clear();
			return Plugin_Stop;
		}
	}
	return Plugin_Continue;
}

public void WeaponDrop_OnRoundEnd(Event event, const char[] name, bool dontBroadcast)
{
	WeaponDrop_Clear();
	WeaponHold_LoseAll();
}
