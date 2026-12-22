// titan-robotweapons: the weapon a killed robot drops (#894). On a robot's
// death (MvM, BLU bot, not a legend or Sentry Buster) a roll by source
// decides; the weapon it held (the active one, else its first holdable one)
// lies where it fell: its stock model turning (a giant's at the giant's size,
// #1422), a glow in the source's colour, a marker for every human and a chat line. The first RED human of the
// robot's class within reach takes it (hold.sp). A drop nobody takes vanishes
// after titan_robotweapons_lifetime seconds; at most ROBOTWEAPON_DROPS_MAX lie
// around at once (a new one replaces the oldest).
// Root-only `sm_robotweapon` drops a copy of a player's active weapon with the
// robot or giant stats in front of them, for a test.

#define ROBOTWEAPON_DROPS_MAX      6
#define ROBOTWEAPON_TICK           0.1
#define ROBOTWEAPON_ANNOTATION_ID  89400
#define ROBOTWEAPON_GLOW_ROBOT     "120 200 255 255"
#define ROBOTWEAPON_GLOW_GIANT     "255 140 40 255"

enum struct RobotDrop
{
	bool active;
	int prop;
	int glow;
	float expires;
	int angle;
	/** How much higher than a normal weapon it floats (a giant's, #1422). */
	float lift;
	RobotWeaponItem item;
}

static RobotDrop s_Drops[ROBOTWEAPON_DROPS_MAX];
static Handle s_hTick;

void Drop_Start()
{
	// Pre: the robot still holds its weapons.
	HookEvent("player_death", Drop_OnPlayerDeath, EventHookMode_Pre);
	HookEventEx("mvm_mission_complete", Drop_OnMissionEnd, EventHookMode_PostNoCopy);
	RegAdminCmd("sm_robotweapon", Drop_Command, ADMFLAG_CHEATS,
		"sm_robotweapon <player> [giant]: drop a robot copy of the player's active weapon in front of them (a test)");
}

/** Map end: the map change frees the entities and the timer. */
void Drop_Reset()
{
	for (int i = 0; i < ROBOTWEAPON_DROPS_MAX; i++)
	{
		s_Drops[i].active = false;
	}
	s_hTick = null;
}

public void Drop_OnMissionEnd(Event event, const char[] name, bool dontBroadcast)
{
	Drop_ClearAll();
}

public Action Drop_OnPlayerDeath(Event event, const char[] name, bool dontBroadcast)
{
	int victim = GetClientOfUserId(event.GetInt("userid"));
	if (victim == 0 || !RobotWeapons_Active() || (event.GetInt("death_flags") & 32) || GetClientTeam(victim) != 3)
	{
		return Plugin_Continue;
	}
	char robot[MAX_NAME_LENGTH];
	GetClientName(victim, robot, sizeof(robot));
	RobotWeaponSource source = RobotWeapon_SourceOf(IsFakeClient(victim), Titan_IsGiant(victim), Titan_IsBusterModel(victim), robot);
	float chance = RobotWeapon_Chance(source, g_cvChance.FloatValue, g_cvGiantChance.FloatValue);
	if (chance <= 0.0 || GetURandomFloat() >= chance)
	{
		return Plugin_Continue;
	}
	RobotWeaponItem item;
	char model[PLATFORM_MAX_PATH];
	if (!Drop_ItemOf(victim, source, robot, item, model, sizeof(model)))
	{
		return Plugin_Continue;
	}
	item.scale = RobotWeapon_ScaleOf(source, GetEntPropFloat(victim, Prop_Send, "m_flModelScale"));
	float origin[3];
	GetClientAbsOrigin(victim, origin);
	Drop_Spawn(origin, item, model, true);
	return Plugin_Continue;
}

/**
 * The robot's weapon to drop (the active one, else the first of slots 0-2 a
 * player can hold, with a model) as an item with its stats and its model on
 * the ground; false for none.
 */
static bool Drop_ItemOf(int robot, RobotWeaponSource source, const char[] robotName, RobotWeaponItem item, char[] model, int maxlen)
{
	int active = GetEntPropEnt(robot, Prop_Send, "m_hActiveWeapon");
	for (int i = -1; i <= 2; i++)
	{
		int weapon = i == -1 ? active : GetPlayerWeaponSlot(robot, i);
		if (weapon <= MaxClients || !IsValidEntity(weapon) || !Drop_WorldModel(weapon, model, maxlen))
		{
			continue;
		}
		for (int s = 0; s <= 2; s++)
		{
			if (GetPlayerWeaponSlot(robot, s) == weapon && Drop_Fill(weapon, s, robot, source, robotName, item))
			{
				return true;
			}
		}
	}
	return false;
}

/** Fill `item` from a weapon entity: what it is, the stats it keeps, full durability. */
static bool Drop_Fill(int weapon, int slot, int owner, RobotWeaponSource source, const char[] robotName, RobotWeaponItem item)
{
	if (!GetEntityClassname(weapon, item.classname, sizeof(item.classname)) || !RobotWeapon_IsHoldable(item.classname)
		|| !HasEntProp(weapon, Prop_Send, "m_iItemDefinitionIndex"))
	{
		return false;
	}
	item.defindex = GetEntProp(weapon, Prop_Send, "m_iItemDefinitionIndex");
	item.slot = slot;
	item.classType = view_as<int>(TF2_GetPlayerClass(owner));
	item.source = source;
	item.maxDurability = RobotWeapon_MaxDurability(source);
	item.durability = item.maxDurability;
	char kind[32];
	RobotWeapon_KindName(item.classname, kind, sizeof(kind));
	RobotWeapon_Title(robotName, kind, item.title, sizeof(item.title));

	int known[ROBOTWEAPON_ATTRS_MAX];
	int knownCount = RobotWeapon_KnownAttrs(known, sizeof(known));
	item.attrCount = 0;
	for (int i = 0; i < knownCount && item.attrCount < ROBOTWEAPON_ATTRS_MAX - 2; i++)
	{
		Address attr = TF2Attrib_GetByDefIndex(weapon, known[i]);
		float value = RobotWeapon_AttrValue(known[i], attr == Address_Null ? 0.0 : TF2Attrib_GetValue(attr), source);
		if (value > 0.0)
		{
			item.attrs[item.attrCount] = known[i];
			item.values[item.attrCount++] = value;
		}
	}
	item.attrs[item.attrCount] = 2025; // killstreak tier: specialized
	item.values[item.attrCount++] = 2.0;
	item.attrs[item.attrCount] = 2014; // killstreak sheen
	item.values[item.attrCount++] = float(RobotWeapon_Sheen(source));
	return true;
}

/** The weapon's model on the ground: its world model, else its own model. */
static bool Drop_WorldModel(int weapon, char[] model, int maxlen)
{
	model[0] = '\0';
	if (HasEntProp(weapon, Prop_Send, "m_iWorldModelIndex"))
	{
		int index = GetEntProp(weapon, Prop_Send, "m_iWorldModelIndex");
		int table = FindStringTable("modelprecache");
		if (index > 0 && table != INVALID_STRING_TABLE)
		{
			ReadStringTable(table, index, model, maxlen);
		}
	}
	if (StrContains(model, ".mdl") == -1)
	{
		GetEntPropString(weapon, Prop_Data, "m_ModelName", model, maxlen);
	}
	return StrContains(model, ".mdl") != -1;
}

/**
 * Root admins and the server console: a robot copy of the player's active
 * weapon 150 units in front of them, as if a robot of their class dropped it.
 */
public Action Drop_Command(int client, int args)
{
	if (args < 1)
	{
		ReplyToCommand(client, "Usage: sm_robotweapon <player> [giant]");
		return Plugin_Handled;
	}
	char pattern[64], kind[16];
	GetCmdArg(1, pattern, sizeof(pattern));
	GetCmdArg(2, kind, sizeof(kind));
	int target = FindTarget(client, pattern, true, false);
	if (target == -1)
	{
		return Plugin_Handled;
	}
	if (!IsPlayerAlive(target) || !g_bAttrib)
	{
		ReplyToCommand(client, "That player is not alive, or tf2attributes is missing.");
		return Plugin_Handled;
	}
	RobotWeaponSource source = StrEqual(kind, "giant", false) ? RobotWeaponSource_Giant : RobotWeaponSource_Robot;
	char robot[32], className[16];
	RobotWeapons_ClassName(view_as<int>(TF2_GetPlayerClass(target)), className, sizeof(className));
	Format(robot, sizeof(robot), "%s%s", source == RobotWeaponSource_Giant ? "Giant " : "", className);
	RobotWeaponItem item;
	char model[PLATFORM_MAX_PATH];
	if (!Drop_ItemOf(target, source, robot, item, model, sizeof(model)))
	{
		ReplyToCommand(client, "That player holds no weapon a robot could drop.");
		return Plugin_Handled;
	}
	item.scale = RobotWeapon_ScaleOf(source, TITAN_GIANT_DEFAULT_SCALE);
	float eyes[3], ahead[3], origin[3];
	GetClientEyeAngles(target, eyes);
	eyes[0] = 0.0;
	GetAngleVectors(eyes, ahead, NULL_VECTOR, NULL_VECTOR);
	GetClientAbsOrigin(target, origin);
	ScaleVector(ahead, 150.0);
	AddVectors(origin, ahead, origin);
	if (!Drop_Spawn(origin, item, model, false))
	{
		ReplyToCommand(client, "The weapon could not be dropped (no entity room).");
		return Plugin_Handled;
	}
	LogAction(client, target, "\"%L\" dropped a robot weapon in front of \"%L\"", client, target);
	return Plugin_Handled;
}

/** Put the weapon (`model` on the ground) at `origin`; `announce` tells everyone in chat. */
static bool Drop_Spawn(const float origin[3], const RobotWeaponItem item, const char[] model, bool announce)
{
	if (!Titan_CanSpawnEntity())
	{
		return false;
	}
	int i = Drop_FreeSlot();
	Drop_Clear(i);
	int prop = CreateEntityByName("prop_dynamic_override");
	if (prop <= MaxClients || !IsValidEntity(prop))
	{
		return false;
	}
	PrecacheModel(model);
	char target[48];
	Format(target, sizeof(target), "titan_robot_weapon_%d", prop);
	DispatchKeyValue(prop, "targetname", target);
	DispatchKeyValue(prop, "model", model);
	DispatchKeyValue(prop, "solid", "0");
	DispatchKeyValue(prop, "disableshadows", "1");
	DispatchSpawn(prop);
	float height = Titan_SetWeaponSize(prop, item.scale);
	float pos[3];
	pos[0] = origin[0];
	pos[1] = origin[1];
	pos[2] = origin[2] + height;
	TeleportEntity(prop, pos, NULL_VECTOR, NULL_VECTOR);

	s_Drops[i].glow = INVALID_ENT_REFERENCE;
	int glow = CreateEntityByName("tf_glow");
	if (glow > MaxClients && IsValidEntity(glow))
	{
		DispatchKeyValue(glow, "target", target);
		DispatchKeyValue(glow, "GlowColor", item.source == RobotWeaponSource_Giant ? ROBOTWEAPON_GLOW_GIANT : ROBOTWEAPON_GLOW_ROBOT);
		DispatchKeyValue(glow, "Mode", "0");
		DispatchSpawn(glow);
		AcceptEntityInput(glow, "Enable");
		s_Drops[i].glow = EntIndexToEntRef(glow);
	}
	s_Drops[i].active = true;
	s_Drops[i].prop = EntIndexToEntRef(prop);
	s_Drops[i].expires = GetGameTime() + g_cvLifetime.FloatValue;
	s_Drops[i].angle = 0;
	s_Drops[i].lift = height - TITAN_WEAPON_DROP_HEIGHT;
	s_Drops[i].item = item;
	if (s_hTick == null)
	{
		s_hTick = CreateTimer(ROBOTWEAPON_TICK, Timer_RobotWeaponTick, _, TIMER_REPEAT | TIMER_FLAG_NO_MAPCHANGE);
	}

	char className[16];
	RobotWeapons_ClassName(item.classType, className, sizeof(className));
	if (announce)
	{
		Titan_PrintPlainAll("\x05%s\x01 dropped! The first \x05%s\x01 to grab it keeps it until it wears out.", item.title, className);
	}
	char text[64];
	Format(text, sizeof(text), "%s (%s)", item.source == RobotWeaponSource_Giant ? "Giant weapon" : "Robot weapon", className);
	Drop_Annotate(i, prop, pos, text);
	return true;
}

/** A free drop slot, else the one that vanishes soonest. */
static int Drop_FreeSlot()
{
	int oldest = 0;
	for (int i = 0; i < ROBOTWEAPON_DROPS_MAX; i++)
	{
		if (!s_Drops[i].active)
		{
			return i;
		}
		if (s_Drops[i].expires < s_Drops[oldest].expires)
		{
			oldest = i;
		}
	}
	return oldest;
}

/** A marker over the weapon for every human, with the distance. */
static void Drop_Annotate(int i, int prop, const float pos[3], const char[] text)
{
	Event event = CreateEvent("show_annotation");
	if (event == null)
	{
		return;
	}
	int visible = 0;
	for (int client = 1; client <= MaxClients && client < 32; client++)
	{
		if (RobotWeapons_IsHuman(client))
		{
			visible |= 1 << client;
		}
	}
	event.SetFloat("worldPosX", pos[0]);
	event.SetFloat("worldPosY", pos[1]);
	event.SetFloat("worldPosZ", pos[2] + 24.0);
	event.SetInt("id", ROBOTWEAPON_ANNOTATION_ID + i);
	event.SetInt("follow_entindex", prop);
	event.SetFloat("lifetime", 8.0);
	event.SetInt("visibilityBitfield", visible);
	event.SetBool("show_distance", true);
	event.SetString("text", text);
	event.SetString("play_sound", "misc/null.wav");
	event.Fire();
}

/** Drop `i` goes (taken, vanished, replaced). */
static void Drop_Clear(int i)
{
	if (!s_Drops[i].active)
	{
		return;
	}
	s_Drops[i].active = false;
	int glow = EntRefToEntIndex(s_Drops[i].glow);
	if (glow != INVALID_ENT_REFERENCE)
	{
		RemoveEntity(glow);
	}
	int prop = EntRefToEntIndex(s_Drops[i].prop);
	if (prop != INVALID_ENT_REFERENCE)
	{
		RemoveEntity(prop);
	}
	Event event = CreateEvent("hide_annotation");
	if (event != null)
	{
		event.SetInt("id", ROBOTWEAPON_ANNOTATION_ID + i);
		event.Fire();
	}
}

/** Every drop goes (mission over, plugin end). */
void Drop_ClearAll()
{
	for (int i = 0; i < ROBOTWEAPON_DROPS_MAX; i++)
	{
		Drop_Clear(i);
	}
}

/** The drops turn, vanish when their time is up, and go to the first player of their class in reach. */
public Action Timer_RobotWeaponTick(Handle timer)
{
	bool any = false;
	float now = GetGameTime();
	for (int i = 0; i < ROBOTWEAPON_DROPS_MAX; i++)
	{
		if (!s_Drops[i].active)
		{
			continue;
		}
		int prop = EntRefToEntIndex(s_Drops[i].prop);
		if (prop == INVALID_ENT_REFERENCE || now >= s_Drops[i].expires)
		{
			Drop_Clear(i);
			continue;
		}
		any = true;
		float pos[3], angles[3];
		GetEntPropVector(prop, Prop_Send, "m_vecOrigin", pos);
		s_Drops[i].angle = (s_Drops[i].angle + 12) % 360;
		angles[1] = float(s_Drops[i].angle);
		TeleportEntity(prop, NULL_VECTOR, angles, NULL_VECTOR);
		pos[2] -= s_Drops[i].lift; // a bigger weapon is taken from no further away
		Drop_TryPickup(i, pos);
	}
	if (!any)
	{
		s_hTick = null;
		return Plugin_Stop;
	}
	return Plugin_Continue;
}

static void Drop_TryPickup(int i, const float pos[3])
{
	for (int client = 1; client <= MaxClients; client++)
	{
		if (!IsClientInGame(client))
		{
			continue;
		}
		float at[3];
		GetClientAbsOrigin(client, at);
		at[2] += 36.0;
		if (RobotWeapon_CanPick(view_as<int>(TF2_GetPlayerClass(client)), s_Drops[i].item.classType, GetClientTeam(client),
			IsPlayerAlive(client), IsFakeClient(client), Hold_Has(client), GetVectorDistance(pos, at))
			&& Hold_Take(client, s_Drops[i].item))
		{
			Drop_Clear(i);
			return;
		}
	}
}
