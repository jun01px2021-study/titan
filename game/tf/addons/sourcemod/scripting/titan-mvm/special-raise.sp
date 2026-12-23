// titan-mvm: a charged robot of staff comes in (#1639, special.sp): which bot, its body, and where it stands.

#define SPECIAL_ICON "titan_special"
#define SPECIAL_RINGS 3          // rings of spots around the aimed one, SPECIAL_RING_GAP apart
#define SPECIAL_RING_SPOTS 8
#define SPECIAL_RING_GAP 90.0
#define SPECIAL_DROP 400.0       // the floor is at most this far under the aimed spot

// Before it spawns: what its last robot left on it goes. Only a TFBot gets the icon, so the icon
// that reads back also says that this is a robot. A bad attribute name must not stop the rest.
static const char g_sSpecialClean[] = "if (self.IsBotOfType(1337)) { NetProps.SetPropString(self, \"m_PlayerClass.m_iszClassIcon\", \"titan_special\"); try { self.LeaveSquad() } catch (e) {} try { self.ClearAllBotAttributes(); self.ClearAllWeaponRestrictions(); self.ClearAllBotTags() } catch (e) {} foreach (a in [\"hidden maxhealth non buffed\", \"max health additive bonus\", \"move speed bonus\", \"move speed penalty\", \"damage bonus\", \"fire rate bonus\", \"faster reload rate\", \"health regen\", \"damage force reduction\", \"airblast vulnerability multiplier\", \"override footstep sound set\"]) { try { self.AddCustomAttribute(a, 1, -1); self.RemoveCustomAttribute(a) } catch (e) {} } }";
// After it spawned: hard, no mission, no bomb (ignore flag 131072) and back to spectator when it dies (32).
static const char g_sSpecialReady[] = "NetProps.SetPropString(self, \"m_PlayerClass.m_iszClassIcon\", \"titan_special\"); try { self.SetDifficulty(2); self.AddBotAttribute(131072 | 32); self.SetMission(0, true) } catch (e) {} self.AddCustomAttribute(\"cannot pick up intelligence\", 1, -1)";

/** Brings one robot in; 0 when no bot is free or the game did not take it. `aimed`: it stands where staff aim. */
int Special_Raise(int client, int tier, int class, bool giant, bool &aimed)
{
	int robot = Special_FreeBot();
	if (robot == 0)
	{
		return 0;
	}
	Special_Enter(robot); // before it spawns: every plugin's player_spawn may ask
	ChangeClientTeam(robot, view_as<int>(TFTeam_Blue));
	TF2_SetPlayerClass(robot, view_as<TFClassType>(class), false, true);
	TF2_RespawnPlayer(robot);
	Special_Entered();
	if (!IsPlayerAlive(robot))
	{
		Special_Forget(robot);
		ChangeClientTeam(robot, view_as<int>(TFTeam_Spectator));
		return 0;
	}
	Special_Run(robot, g_sSpecialReady);
	if (!Special_HasIcon(robot))
	{
		// Its death would take one off the wave: it goes, and the population makes a new bot.
		LogMessage("Special robot: %N did not take the icon %s and was removed", robot, SPECIAL_ICON);
		KickClient(robot);
		return 0;
	}
	SetEntProp(robot, Prop_Send, "m_nCurrency", 0);
	Special_Dress(robot, class, giant);
	char label[32], title[48];
	Charge_ClassName(robot, label, sizeof(label));
	Charge_NameText(tier, label, title, sizeof(title));
	SetClientName(robot, title);
	aimed = Special_Place(client, robot, tier, giant);
	Special_Give(robot, tier);
	return robot;
}

/** A robot of the population that waits dead in spectator, cleaned of its last life. */
static int Special_FreeBot()
{
	for (int client = 1; client <= MaxClients; client++)
	{
		if (!IsClientInGame(client) || !IsFakeClient(client) || IsClientSourceTV(client) || IsClientReplay(client)
			|| IsPlayerAlive(client) || GetClientTeam(client) != view_as<int>(TFTeam_Spectator))
		{
			continue;
		}
		Special_Run(client, g_sSpecialClean);
		if (Special_HasIcon(client))
		{
			return client;
		}
	}
	return 0;
}

static void Special_Run(int robot, const char[] code)
{
	SetVariantString(code);
	AcceptEntityInput(robot, "RunScriptCode", robot, robot); // runs now, in this frame
}

static bool Special_HasIcon(int robot)
{
	char icon[32];
	if (HasEntProp(robot, Prop_Send, "m_iszClassIcon"))
	{
		GetEntPropString(robot, Prop_Send, "m_iszClassIcon", icon, sizeof(icon));
	}
	return StrEqual(icon, SPECIAL_ICON);
}

/** The robot's model; a giant also gets TF2's size, health and pace for one. */
static void Special_Dress(int robot, int class, bool giant)
{
	char name[16], model[PLATFORM_MAX_PATH], code[192];
	Titan_ClassName(view_as<TFClassType>(class), name, sizeof(name));
	if (StrEqual(name, "demoman"))
	{
		strcopy(name, sizeof(name), "demo");
	}
	FormatEx(model, sizeof(model), giant ? "models/bots/%s_boss/bot_%s_boss.mdl" : "models/bots/%s/bot_%s.mdl", name, name);
	PrecacheModel(model, true);
	SetVariantString(model);
	AcceptEntityInput(robot, "SetCustomModel");
	SetEntProp(robot, Prop_Send, "m_bUseClassAnimations", 1);
	SetEntProp(robot, Prop_Send, "m_bIsMiniBoss", giant ? 1 : 0);
	FormatEx(code, sizeof(code), "%.2f 0", giant ? TITAN_GIANT_DEFAULT_SCALE : 1.0);
	SetVariantString(code);
	AcceptEntityInput(robot, "SetModelScale");
	if (giant)
	{
		int health = Titan_GiantHealth(class);
		FormatEx(code, sizeof(code), "self.AddCustomAttribute(\"max health additive bonus\", %d, -1); self.AddCustomAttribute(\"move speed penalty\", 0.5, -1)",
			health - GetClientHealth(robot));
		Special_Run(robot, code);
		SetEntityHealth(robot, health);
	}
}

// ---- where ----

/** Puts the robot where staff aim, or at the robot spawn when it has no room there. True for the first. */
static bool Special_Place(int client, int robot, int tier, bool giant)
{
	float at[3], mins[3], maxs[3];
	Walls_Hull(robot, mins, maxs);
	float now = GetEntPropFloat(robot, Prop_Send, "m_flModelScale");
	if (now > 0.0) // room for the size its tier gives it
	{
		float grown = Charge_Scale(now, tier, giant) / now;
		ScaleVector(mins, grown);
		ScaleVector(maxs, grown);
	}
	bool aimed = client > 0 && Special_AimSpot(client, robot, mins, maxs, at);
	if (aimed || Special_SpawnSpot(robot, mins, maxs, at))
	{
		TeleportEntity(robot, at, NULL_VECTOR, view_as<float>({ 0.0, 0.0, 0.0 }));
	}
	return aimed;
}

static bool Special_AimSpot(int client, int robot, const float mins[3], const float maxs[3], float at[3])
{
	float eyes[3], angles[3], aim[3], normal[3];
	GetClientEyePosition(client, eyes);
	GetClientEyeAngles(client, angles);
	Handle trace = TR_TraceRayFilterEx(eyes, angles, MASK_SOLID, RayType_Infinite, Special_OnTrace);
	bool hit = TR_DidHit(trace);
	TR_GetEndPosition(aim, trace);
	TR_GetPlaneNormal(trace, normal);
	delete trace;
	if (!hit)
	{
		return false;
	}
	ScaleVector(normal, maxs[0] + 4.0); // off the wall it hit; off the floor it falls back
	AddVectors(aim, normal, aim);
	aim[2] += 8.0;
	for (int ring = 0; ring <= SPECIAL_RINGS; ring++)
	{
		int spots = ring == 0 ? 1 : SPECIAL_RING_SPOTS;
		for (int spot = 0; spot < spots; spot++)
		{
			float angle = DegToRad(360.0 / float(spots) * float(spot));
			float top[3];
			top = aim;
			top[0] += Cosine(angle) * SPECIAL_RING_GAP * float(ring);
			top[1] += Sine(angle) * SPECIAL_RING_GAP * float(ring);
			if (Special_Sees(aim, top) && Special_Floor(top, mins, maxs, at) && Special_Free(robot, mins, maxs, at))
			{
				return true;
			}
		}
	}
	return false;
}

static bool Special_Sees(const float from[3], const float to[3])
{
	Handle trace = TR_TraceRayFilterEx(from, to, MASK_SOLID, RayType_EndPoint, Special_OnTrace);
	bool clear = !TR_DidHit(trace);
	delete trace;
	return clear;
}

/** The floor under `top`, where the robot's hull lands. */
static bool Special_Floor(const float top[3], const float mins[3], const float maxs[3], float at[3])
{
	float bottom[3];
	bottom = top;
	bottom[2] -= SPECIAL_DROP;
	Handle trace = TR_TraceHullFilterEx(top, bottom, mins, maxs, MASK_PLAYERSOLID, Special_OnTrace);
	bool lands = TR_DidHit(trace) && !TR_StartSolid(trace);
	TR_GetEndPosition(at, trace);
	delete trace;
	at[2] += 1.0;
	return lands;
}

/** The hull is in nothing solid, and no other player stands there. */
static bool Special_Free(int robot, const float mins[3], const float maxs[3], const float at[3])
{
	if (!Stuck_HullClear(at, mins, maxs))
	{
		return false;
	}
	float room = maxs[0] * 2.0 + 8.0;
	for (int other = 1; other <= MaxClients; other++)
	{
		if (other == robot || !IsClientInGame(other) || !IsPlayerAlive(other))
		{
			continue;
		}
		float from[3];
		GetClientAbsOrigin(other, from);
		if (FloatAbs(from[2] - at[2]) < maxs[2] && FloatAbs(from[0] - at[0]) < room && FloatAbs(from[1] - at[1]) < room)
		{
			return false;
		}
	}
	return true;
}

public bool Special_OnTrace(int entity, int mask)
{
	return entity == 0 || entity > MaxClients;
}

/** The robots' own spawn: "spawnbot" first, then another robot spawn, then any of BLU. */
static bool Special_SpawnSpot(int robot, const float mins[3], const float maxs[3], float at[3])
{
	int best = 0;
	int spawn = -1;
	char name[64];
	while ((spawn = FindEntityByClassname(spawn, "info_player_teamspawn")) != -1)
	{
		if (GetEntProp(spawn, Prop_Send, "m_iTeamNum") != view_as<int>(TFTeam_Blue) || GetEntProp(spawn, Prop_Data, "m_bDisabled") != 0)
		{
			continue;
		}
		GetEntPropString(spawn, Prop_Data, "m_iName", name, sizeof(name));
		int score = StrEqual(name, "spawnbot", false) ? 3 : StrContains(name, "spawnbot", false) == 0 ? 2 : 1;
		if (score <= best)
		{
			continue;
		}
		float spot[3];
		GetEntPropVector(spawn, Prop_Data, "m_vecAbsOrigin", spot);
		if (Special_Free(robot, mins, maxs, spot))
		{
			best = score;
			at = spot;
		}
	}
	return best > 0;
}
