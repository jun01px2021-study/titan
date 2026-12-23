// titan-cosmetics: Death Ragdoll items (titantf/titan#1485): how a dead body
// looks. One item fits two loadout slots: `ragdoll` is the owner's own body,
// `killragdoll` the bodies of the players they kill. The dead player's own
// choice wins; the killer's shows only when the dead player has none. Replaces
// specialragdolls.sp, whose choice lived on one server.
//
// - The look is read at the death (snapshot `loadout.slots.<key>.function`, an
//   id of DEATH_RAGDOLL_LOOKS in @hype/contracts/death-ragdolls). Random picks
//   one of the others for each death.
// - A client draws a body once, when it first arrives. player_death fires just
//   before the engine makes the body, and the damage hook ends just after, in
//   the same frame: the body is styled there, in place, so there is still one
//   body per death and the engine cleans it up. A death without damage
//   (`kill`, a team change) gets a styled copy the frame after.
// - A Dead Ringer's fake body gets the same look as a real one: a plain one
//   would give the Spy away. The Spy stays hidden.
// - A robot whose model cannot do a look (no pieces, no joints, a giant that
//   never dissolves) keeps its normal death (Ragdolls_Fits, #1654).
// - The engine hides the dead player's own model with m_nRenderFX at every real
//   death. Never clear it: that model then stays in the air beside the body (#1654).
// - Golden and Ice skins keep their own statue (skin_statue.sp), and Midas Touch
//   (titan-cheats) keeps turning kills to gold instead of the killer's look.
//
// `sm_ragdoll_check` (server console, nobody playing) kills every living bot
// and robot with the next look for its model, in both slots, and logs how many
// bodies each death leaves. game/tests/ragdolls.sh runs it on a real server.

#define RAGDOLL_NONE -1
#define RAGDOLL_RANDOM "Random"
#define RAGDOLL_OWN "ragdoll"
#define RAGDOLL_KILLS "killragdoll"
/** kRenderFxRagdoll: with it no client draws the dead player's own model, only the body. */
#define RAGDOLL_RENDERFX_HIDDEN 23

/** `sm_ragdoll_check`: enough for a boss. */
#define RAGDOLL_CHECK_DAMAGE 9999999.0

/** The item functions, in the order of the enum TitanRagdoll. */
static const char s_RagdollLooks[][] =
{
	"Gold", "Ice", "Burning", "Electrocuted", "Ash", "Dissolve", "Shatter", "Decapitated", "Gibs", "Launch"
};

/** The look the player's next body gets, set at player_death. */
static int s_iPending[MAXPLAYERS + 1] = { RAGDOLL_NONE, ... };
static bool s_bFeign[MAXPLAYERS + 1];
/** `sm_ragdoll_check`: the look a bot has "equipped" for its own body and for its kills. */
static int s_iTestOwn[MAXPLAYERS + 1] = { RAGDOLL_NONE, ... };
static int s_iTestKills[MAXPLAYERS + 1] = { RAGDOLL_NONE, ... };
/** What each robot model can fall into, read once. */
static StringMap s_hParts;

void Ragdolls_Init()
{
	RegServerCmd("sm_ragdoll_check", Command_RagdollCheck, "Put every Death Ragdoll look on the living bots, kill them and log the bodies (#1485)");
	for (int client = 1; client <= MaxClients; client++)
	{
		if (IsClientInGame(client))
		{
			Ragdolls_OnClient(client);
		}
	}
}

/** Bots too: a killer's look shows on them. */
void Ragdolls_OnClient(int client)
{
	Ragdolls_Reset(client);
	SDKHook(client, SDKHook_OnTakeDamagePost, Ragdolls_OnTakeDamagePost);
}

void Ragdolls_Reset(int client)
{
	s_iPending[client] = RAGDOLL_NONE;
	s_iTestOwn[client] = RAGDOLL_NONE;
	s_iTestKills[client] = RAGDOLL_NONE;
}

/** The look `client` has in `slot`, RAGDOLL_NONE without one. */
static int Ragdolls_Look(int client, const char[] slot)
{
	if (client < 1 || client > MaxClients || !IsClientInGame(client))
	{
		return RAGDOLL_NONE;
	}
	if (IsFakeClient(client))
	{
		return StrEqual(slot, RAGDOLL_OWN) ? s_iTestOwn[client] : s_iTestKills[client];
	}
	char path[48], look[32];
	FormatEx(path, sizeof(path), "loadout.slots.%s.function", slot);
	if (!g_bApi || !TitanAPI_GetString(client, path, look, sizeof(look)))
	{
		return RAGDOLL_NONE;
	}
	if (StrEqual(look, RAGDOLL_RANDOM))
	{
		return GetRandomInt(0, sizeof(s_RagdollLooks) - 1);
	}
	for (int i = 0; i < sizeof(s_RagdollLooks); i++)
	{
		if (StrEqual(look, s_RagdollLooks[i]))
		{
			return i;
		}
	}
	return RAGDOLL_NONE;
}

/** The model a client draws `client`'s body with. */
static void Ragdolls_Model(int client, char[] model, int size)
{
	GetEntPropString(client, Prop_Send, "m_iszCustomModel", model, size);
	if (model[0] == '\0')
	{
		GetClientModel(client, model, size);
	}
}

/** Robots only: players' models can do every look. */
static bool Ragdolls_Fits(int victim, int look)
{
	if (!IsFakeClient(victim))
	{
		return true;
	}
	char model[PLATFORM_MAX_PATH];
	Ragdolls_Model(victim, model, sizeof(model));
	if (StrContains(model, "models/player/", false) == 0)
	{
		return true;
	}
	if (s_hParts == null)
	{
		s_hParts = new StringMap();
	}
	TitanRagdollParts parts;
	if (!s_hParts.GetArray(model, parts, sizeof(parts)))
	{
		Titan_ReadRagdollParts(model, parts);
		s_hParts.SetArray(model, parts, sizeof(parts));
	}
	return Titan_RagdollFits(view_as<TitanRagdoll>(look), GetEntProp(victim, Prop_Send, "m_bIsMiniBoss") != 0,
		parts.solids, parts.pieces, parts.head);
}

/** player_death, before the engine makes the body: whose look it gets. */
void Ragdolls_OnDeath(int victim, int attacker, bool feign)
{
	s_iPending[victim] = RAGDOLL_NONE;
	if (SkinApply_LeavesStatue(victim))
	{
		return;
	}
	int look = Ragdolls_Look(victim, RAGDOLL_OWN);
	if (look == RAGDOLL_NONE && attacker != victim && !Ragdolls_Midas(attacker))
	{
		look = Ragdolls_Look(attacker, RAGDOLL_KILLS);
	}
	if (look == RAGDOLL_NONE || !Ragdolls_Fits(victim, look))
	{
		return;
	}
	s_iPending[victim] = look;
	s_bFeign[victim] = feign;
	RequestFrame(Frame_Ragdoll, GetClientUserId(victim));
}

/** The attacker's Midas Touch code is on: titan-cheats turns the body to gold. */
static bool Ragdolls_Midas(int attacker)
{
	return attacker > 0 && LibraryExists(TITAN_CHEATS_LIBRARY) && TitanCheats_GoldenBodies(attacker);
}

/** The end of the damage that killed: the body was made in this frame, no client has it yet. */
public void Ragdolls_OnTakeDamagePost(int victim, int attacker, int inflictor, float damage, int damagetype)
{
	if (s_iPending[victim] == RAGDOLL_NONE)
	{
		return;
	}
	int ragdoll = s_bFeign[victim] ? Ragdolls_FeignBody(victim) : Titan_RagdollOf(victim);
	if (ragdoll == -1)
	{
		return;
	}
	TitanRagdoll look = view_as<TitanRagdoll>(s_iPending[victim]);
	s_iPending[victim] = RAGDOLL_NONE;
	Titan_StyleRagdoll(ragdoll, look);
}

/** The frame after: a death without damage has its body only now. */
public void Frame_Ragdoll(int userid)
{
	int victim = GetClientOfUserId(userid);
	if (victim == 0 || s_iPending[victim] == RAGDOLL_NONE)
	{
		return;
	}
	TitanRagdoll look = view_as<TitanRagdoll>(s_iPending[victim]);
	s_iPending[victim] = RAGDOLL_NONE;
	if (IsClientInGame(victim) && !s_bFeign[victim])
	{
		Titan_SwapRagdoll(victim, look);
	}
}

/** The body of the Spy's fake death: the engine keeps it apart from m_hRagdoll. */
static int Ragdolls_FeignBody(int victim)
{
	int ragdoll = -1;
	while ((ragdoll = FindEntityByClassname(ragdoll, "tf_ragdoll")) != -1)
	{
		if (GetEntProp(ragdoll, Prop_Send, "m_bFeignDeath") != 0 && GetEntPropEnt(ragdoll, Prop_Send, "m_hPlayer") == victim)
		{
			return ragdoll;
		}
	}
	return -1;
}

/** What `client` is, for the check's log lines. */
static void Ragdolls_Kind(int client, char[] kind, int size)
{
	char model[PLATFORM_MAX_PATH];
	Ragdolls_Model(client, model, sizeof(model));
	if (Titan_IsBusterModel(client))
	{
		strcopy(kind, size, "Sentry Buster");
	}
	else if (HasEntProp(client, Prop_Send, "m_bUseBossHealthBar") && GetEntProp(client, Prop_Send, "m_bUseBossHealthBar") != 0)
	{
		strcopy(kind, size, "boss");
	}
	else if (Titan_IsGiant(client))
	{
		strcopy(kind, size, "giant");
	}
	else
	{
		strcopy(kind, size, StrContains(model, "models/player/", false) == 0 ? "player" : "robot");
	}
	int slash = FindCharInString(model, '/', true);
	ReplaceString(model, sizeof(model), ".mdl", "", false);
	Format(kind, size, "%s %s", kind, model[slash + 1]);
}

/** The bodies a client draws of a dead player: the ragdolls, and their own model when the engine's mark is gone. */
static int Ragdolls_Bodies(int victim)
{
	int count = GetEntProp(victim, Prop_Send, "m_nRenderFX") == RAGDOLL_RENDERFX_HIDDEN ? 0 : 1;
	int ragdoll = -1;
	while ((ragdoll = FindEntityByClassname(ragdoll, "tf_ragdoll")) != -1)
	{
		if (GetEntPropEnt(ragdoll, Prop_Send, "m_hPlayer") == victim)
		{
			count++;
		}
	}
	return count;
}

/** `body` has this look, and nothing on it that hides the look. */
static bool Ragdolls_Shows(int body, TitanRagdoll look)
{
	if ((GetEntProp(body, Prop_Send, "m_bGib") != 0) != (look == TitanRagdoll_Gibs))
	{
		return false;
	}
	int custom = GetEntProp(body, Prop_Send, "m_iDamageCustom");
	switch (look)
	{
		case TitanRagdoll_Gold: return GetEntProp(body, Prop_Send, "m_bGoldRagdoll") != 0;
		case TitanRagdoll_Ice: return GetEntProp(body, Prop_Send, "m_bIceRagdoll") != 0;
		case TitanRagdoll_Burning: return GetEntProp(body, Prop_Send, "m_bBurning") != 0;
		case TitanRagdoll_Electrocuted: return GetEntProp(body, Prop_Send, "m_bElectrocuted") != 0;
		case TitanRagdoll_Ash: return GetEntProp(body, Prop_Send, "m_bBecomeAsh") != 0;
		case TitanRagdoll_Dissolve: return custom == TF_CUSTOM_PLASMA;
		case TitanRagdoll_Shatter: return custom == TF_CUSTOM_PLASMA_CHARGED;
		case TitanRagdoll_Decapitated: return custom == TF_CUSTOM_DECAPITATION;
		case TitanRagdoll_Launch:
		{
			float speed[3];
			GetEntPropVector(body, Prop_Send, "m_vecRagdollVelocity", speed);
			return speed[2] >= TITAN_RAGDOLL_LAUNCH_SPEED - 1.0;
		}
	}
	return true;
}

/** A kill as in play: the last argument lets the damage hooks run, which are skipped by default (#1654). */
static void Ragdolls_CheckKill(int victim, int killer)
{
	SDKHooks_TakeDamage(victim, killer, killer, RAGDOLL_CHECK_DAMAGE, DMG_BULLET, -1, NULL_VECTOR, NULL_VECTOR, false);
}

/**
 * Every living bot and robot dies once. Each model goes through all looks by
 * itself with a look of its own, then by an enemy with a look for its kills,
 * then without damage.
 */
public Action Command_RagdollCheck(int args)
{
	int bots[MAXPLAYERS + 1], count;
	for (int client = 1; client <= MaxClients; client++)
	{
		if (Cosmetics_IsHuman(client))
		{
			LogMessage("Death Ragdoll check: not while players are on.");
			return Plugin_Handled;
		}
		if (IsClientInGame(client) && IsPlayerAlive(client) && !SkinApply_LeavesStatue(client))
		{
			bots[count++] = client;
		}
	}
	static StringMap s_hNext;
	if (s_hNext == null)
	{
		s_hNext = new StringMap();
	}
	for (int i = 0; i < count; i++)
	{
		int victim = bots[i], killer = 0, next = 0;
		char kind[64];
		Ragdolls_Kind(victim, kind, sizeof(kind));
		s_hNext.GetValue(kind, next);
		s_hNext.SetValue(kind, next + 1);
		int look = next % sizeof(s_RagdollLooks), way = next / sizeof(s_RagdollLooks) % 3;
		for (int j = 0; j < count && way == 1; j++)
		{
			killer = GetClientTeam(bots[j]) != GetClientTeam(victim) ? bots[j] : killer;
		}
		// Blown to pieces without damage, a giant has no body to swap: that death stays normal.
		bool giant = Titan_IsGiant(victim) || GetEntProp(victim, Prop_Send, "m_bIsMiniBoss") != 0; // a Sentry Buster too
		bool fits = Ragdolls_Fits(victim, look) && (way != 2 || !giant);
		if (killer != 0)
		{
			s_iTestKills[killer] = look;
			Ragdolls_CheckKill(victim, killer);
			s_iTestKills[killer] = RAGDOLL_NONE;
		}
		else
		{
			s_iTestOwn[victim] = look;
			if (way == 2)
			{
				ForcePlayerSuicide(victim);
			}
			else
			{
				Ragdolls_CheckKill(victim, victim);
			}
			s_iTestOwn[victim] = RAGDOLL_NONE;
		}
		DataPack pack = new DataPack();
		pack.WriteCell(GetClientUserId(victim));
		pack.WriteCell(look);
		pack.WriteCell(fits);
		pack.WriteString(kind);
		pack.WriteString(killer != 0 ? "killer's slot" : way == 2 ? "own slot, no damage" : "own slot");
		CreateTimer(0.2, Timer_RagdollCheck, pack, TIMER_FLAG_NO_MAPCHANGE | TIMER_DATA_HNDL_CLOSE);
	}
	LogMessage("Death Ragdoll check: %d living bots.", count);
	return Plugin_Handled;
}

public Action Timer_RagdollCheck(Handle timer, DataPack pack)
{
	pack.Reset();
	int victim = GetClientOfUserId(pack.ReadCell());
	int look = pack.ReadCell();
	bool fits = pack.ReadCell();
	char kind[64], slot[32];
	pack.ReadString(kind, sizeof(kind));
	pack.ReadString(slot, sizeof(slot));
	if (victim == 0 || !IsClientInGame(victim))
	{
		return Plugin_Stop;
	}
	if (IsPlayerAlive(victim))
	{
		LogMessage("Death Ragdoll check: %s on %s (%s): still alive.", s_RagdollLooks[look], kind, slot);
		return Plugin_Stop;
	}
	int body = Titan_RagdollOf(victim), bodies = Ragdolls_Bodies(victim);
	bool shows = body != -1 && Ragdolls_Shows(body, view_as<TitanRagdoll>(look));
	LogMessage("Death Ragdoll check: %s on %s (%s): %d %s, %s.", s_RagdollLooks[look], kind, slot, bodies,
		bodies == 1 ? "body" : "bodies", shows ? "look shown" : fits ? "look missing" : "normal death");
	return Plugin_Stop;
}
