// titan-admin: shadow bans (#261, legacy titan/admin/shadowban.sp). A cheater
// or griefer keeps playing, deals no damage to other players and takes more
// from them. Staff give and lift them on titan.tf (the player's staff page).
//
// Who: the `shadowBan` section, on official servers only. Only an answer that
// came live from the API counts, never titan-api's cached copy: when the API
// can't be reached nobody is shadow banned. The end date is checked on every
// use, so it stops by itself. A reconnect, a map change and another server
// all load the section again.
//
// Damage to people is stopped at the source (OnTakeDamage: no hit, afterburn,
// bleed, stun by damage or knockback) and again in OnTakeDamageAlive, which
// also sees damage dealt with SDKHooks_TakeDamage (items, perks). The dealer
// is the attacker or whoever owns the building or projectile, so sentries and
// reflected shots count for the right player. What harms people without
// damage is stopped apart: sappers come off, and Uber, airblast and the
// throwables (Jarate, Mad Milk, Gas Passer) do nothing. Plain healing stays.
//
// MvM: robots and the tank take half damage from a shadow banned player, so
// they neither carry the run nor leave the team a slot that does nothing.
//
// The player must not find out: no chat, HUD, console or log line about it
// here, and no command that shows it.

#define SHADOWBAN_SECTION "shadowBan"
/** Times the damage a shadow banned player takes from players and robots. */
#define SHADOWBAN_TAKEN_FACTOR 2.0
/** Times the damage a shadow banned player deals to robots and the tank. */
#define SHADOWBAN_ROBOT_FACTOR 0.5
/** Owner of an owner of the thing that hit: a sentry's rocket, its sentry, its engineer. */
#define SHADOWBAN_OWNER_DEPTH 3

/** Unix time each client's shadow ban ends, 0 for none. */
static int s_iShadowUntil[MAXPLAYERS + 1];

void ShadowBan_Init()
{
	HookEvent("player_sapped_object", ShadowBan_OnSapped);
	for (int client = 1; client <= MaxClients; client++)
	{
		if (IsClientInGame(client))
		{
			ShadowBan_Hook(client);
		}
	}
	static const char classes[][] = { "obj_sentrygun", "obj_dispenser", "obj_teleporter", "tank_boss" };
	for (int i = 0; i < sizeof(classes); i++)
	{
		int entity = -1;
		while ((entity = FindEntityByClassname(entity, classes[i])) != -1)
		{
			ShadowBan_OnEntityCreated(entity, classes[i]);
		}
	}
}

void ShadowBan_Reset(int client)
{
	s_iShadowUntil[client] = 0;
}

/** titan-api is gone: nobody can be checked, so nobody is shadow banned. */
void ShadowBan_ResetAll()
{
	for (int client = 1; client <= MaxClients; client++)
	{
		ShadowBan_Reset(client);
	}
}

/** Every client, bots too: robots take damage from a shadow banned player. */
void ShadowBan_OnClientPutInServer(int client)
{
	ShadowBan_Hook(client);
	ShadowBan_Read(client);
}

static void ShadowBan_Hook(int client)
{
	SDKHook(client, SDKHook_OnTakeDamage, ShadowBan_OnTakeDamage);
	SDKHook(client, SDKHook_OnTakeDamageAlive, ShadowBan_OnTakeDamageAlive);
}

void ShadowBan_OnEntityCreated(int entity, const char[] classname)
{
	if (StrEqual(classname, "obj_sentrygun") || StrEqual(classname, "obj_dispenser")
		|| StrEqual(classname, "obj_teleporter") || StrEqual(classname, "tank_boss"))
	{
		SDKHook(entity, SDKHook_OnTakeDamage, ShadowBan_OnObjectDamage);
	}
}

/** Take over what the section says. Anything but a live "yes" means no. */
void ShadowBan_Read(int client)
{
	ShadowBan_Reset(client);
	if (!g_bApi || !IsClientConnected(client) || IsFakeClient(client)
		|| !TitanAPI_IsPlayerLoaded(client) || TitanAPI_IsPlayerFromCache(client))
	{
		return;
	}
	bool active;
	int until;
	if (TitanAPI_GetBool(client, "shadowBan.active", active) && active
		&& TitanAPI_GetInt(client, "shadowBan.expiresAt", until) && until > TitanAPI_Now())
	{
		s_iShadowUntil[client] = until;
	}
}

static bool ShadowBan_Is(int client)
{
	if (s_iShadowUntil[client] == 0)
	{
		return false;
	}
	if (TitanAPI_Now() >= s_iShadowUntil[client])
	{
		ShadowBan_Reset(client);
		return false;
	}
	return true;
}

/* ---------------------------------- who hit --------------------------------- */

/** The player behind a hit: the attacker, or who owns what hit; 0 for the map. */
static int ShadowBan_Dealer(int attacker, int inflictor)
{
	int dealer = ShadowBan_OwnerOf(attacker);
	return dealer != 0 ? dealer : ShadowBan_OwnerOf(inflictor);
}

static int ShadowBan_OwnerOf(int entity)
{
	static const char props[][] = { "m_hBuilder", "m_hThrower", "m_hOwnerEntity" };
	for (int depth = 0; depth <= SHADOWBAN_OWNER_DEPTH; depth++)
	{
		if (entity >= 1 && entity <= MaxClients)
		{
			return entity;
		}
		if (entity <= MaxClients || !IsValidEntity(entity))
		{
			return 0;
		}
		int owner = -1;
		for (int i = 0; i < sizeof(props) && owner == -1; i++)
		{
			if (HasEntProp(entity, Prop_Send, props[i]))
			{
				owner = GetEntPropEnt(entity, Prop_Send, props[i]);
			}
		}
		entity = owner;
	}
	return 0;
}

/** An MvM robot: the only client a shadow banned player may still hurt. */
static bool ShadowBan_IsRobot(int client)
{
	return IsFakeClient(client) && GetClientTeam(client) == view_as<int>(TFTeam_Blue) && Titan_IsMvM();
}

/* ----------------------------------- damage ---------------------------------- */

public Action ShadowBan_OnTakeDamage(int victim, int &attacker, int &inflictor, float &damage, int &damagetype,
	int &weapon, float damageForce[3], float damagePosition[3], int damagecustom)
{
	int dealer = ShadowBan_Dealer(attacker, inflictor);
	if (dealer == 0 || dealer == victim || !ShadowBan_Is(dealer) || ShadowBan_IsRobot(victim))
	{
		return Plugin_Continue;
	}
	if (damagecustom == TF_CUSTOM_TELEFRAG)
	{
		// The one on the exit lives, so the two would be stuck in each other.
		RequestFrame(ShadowBan_Unstick, GetClientUserId(dealer));
	}
	damage = 0.0;
	return Plugin_Handled;
}

public Action ShadowBan_OnTakeDamageAlive(int victim, int &attacker, int &inflictor, float &damage, int &damagetype,
	int &weapon, float damageForce[3], float damagePosition[3], int damagecustom)
{
	int dealer = ShadowBan_Dealer(attacker, inflictor);
	if (dealer == 0 || dealer == victim)
	{
		return Plugin_Continue;
	}
	if (ShadowBan_Is(dealer))
	{
		if (!ShadowBan_IsRobot(victim))
		{
			damage = 0.0;
			return Plugin_Handled;
		}
		if (damagecustom == TF_CUSTOM_TELEFRAG)
		{
			return Plugin_Continue;
		}
		damage *= SHADOWBAN_ROBOT_FACTOR;
		return Plugin_Changed;
	}
	if (ShadowBan_Is(victim))
	{
		damage *= SHADOWBAN_TAKEN_FACTOR;
		return Plugin_Changed;
	}
	return Plugin_Continue;
}

/** Buildings and the tank. Their own buildings stay theirs to break. */
public Action ShadowBan_OnObjectDamage(int victim, int &attacker, int &inflictor, float &damage, int &damagetype,
	int &weapon, float damageForce[3], float damagePosition[3], int damagecustom)
{
	int dealer = ShadowBan_Dealer(attacker, inflictor);
	if (dealer == 0 || !ShadowBan_Is(dealer))
	{
		return Plugin_Continue;
	}
	int owner = ShadowBan_OwnerOf(victim);
	if (owner == dealer)
	{
		return Plugin_Continue;
	}
	if (Titan_IsMvM() && GetEntProp(victim, Prop_Send, "m_iTeamNum") == view_as<int>(TFTeam_Blue)
		&& (owner == 0 || IsFakeClient(owner)))
	{
		damage *= SHADOWBAN_ROBOT_FACTOR;
		return Plugin_Changed;
	}
	damage = 0.0;
	return Plugin_Handled;
}

public void ShadowBan_Unstick(int userid)
{
	int client = GetClientOfUserId(userid);
	if (client > 0 && IsClientInGame(client) && IsPlayerAlive(client))
	{
		ForcePlayerSuicide(client);
	}
}

/* ------------------------------- harm without damage ------------------------------ */

/** A sapper turns a building off before it does any damage: it comes off at once. */
public void ShadowBan_OnSapped(Event event, const char[] name, bool dontBroadcast)
{
	int client = GetClientOfUserId(event.GetInt("userid"));
	int sapper = event.GetInt("sapperid");
	if (client > 0 && ShadowBan_Is(client) && !Titan_IsMvM() && sapper > MaxClients && IsValidEntity(sapper))
	{
		RequestFrame(ShadowBan_BreakSapper, EntIndexToEntRef(sapper));
	}
}

public void ShadowBan_BreakSapper(int ref)
{
	int sapper = EntRefToEntIndex(ref);
	if (sapper > MaxClients && IsValidEntity(sapper))
	{
		SetVariantInt(1000);
		AcceptEntityInput(sapper, "RemoveHealth");
	}
}

/** Uber, airblast and throwables hurt people without a hit. In MvM they only meet robots. */
Action ShadowBan_OnPlayerRunCmd(int client, int &buttons)
{
	if (s_iShadowUntil[client] == 0 || (buttons & (IN_ATTACK | IN_ATTACK2)) == 0
		|| !IsPlayerAlive(client) || !ShadowBan_Is(client) || Titan_IsMvM())
	{
		return Plugin_Continue;
	}
	int weapon = GetEntPropEnt(client, Prop_Send, "m_hActiveWeapon");
	if (weapon <= MaxClients || !IsValidEntity(weapon))
	{
		return Plugin_Continue;
	}
	char classname[64];
	GetEntityClassname(weapon, classname, sizeof(classname));
	int before = buttons;
	if (StrContains(classname, "tf_weapon_jar") == 0)
	{
		buttons &= ~IN_ATTACK;
	}
	else if (StrEqual(classname, "tf_weapon_medigun") || StrEqual(classname, "tf_weapon_flamethrower")
		|| StrEqual(classname, "tf_weapon_rocketlauncher_fireball"))
	{
		buttons &= ~IN_ATTACK2;
	}
	return buttons == before ? Plugin_Continue : Plugin_Changed;
}
