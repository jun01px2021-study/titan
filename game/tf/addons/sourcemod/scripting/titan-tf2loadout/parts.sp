// titan-tf2loadout: the Strange Parts that count no kills (#1911): damage and
// hits on players, healing, teammates put out, projectiles sent back, buildings
// and Sappers destroyed, tanks. By TF2's own rules: the other player has to be a
// person too, and healing, putting out, sending back and tanks count for the
// weapon in the player's hands.

/** Entities with an edict; buildings are among them. */
#define PARTS_EDICTS 2048
/** `objecttype` of a Sapper in object_destroyed. */
#define PARTS_SAPPER 3

/* The last hit on each building: with which weapon and by whom (user id). */
static int s_iHitWeapon[PARTS_EDICTS];
static int s_iHitBy[PARTS_EDICTS];
/* Who hurt which tank: its reference and the player's user id. */
static ArrayList s_hTankHits;

void Parts_Start()
{
	s_hTankHits = new ArrayList(2);
	HookEvent("player_healed", Parts_OnHealed);
	HookEvent("player_extinguished", Parts_OnExtinguished);
	HookEvent("object_deflected", Parts_OnDeflected);
	HookEvent("object_destroyed", Parts_OnBuildingDestroyed);
	HookEvent("npc_hurt", Parts_OnNpcHurt);
	for (int client = 1; client <= MaxClients; client++)
	{
		if (IsClientInGame(client))
		{
			Parts_OnClientPutInServer(client);
		}
	}
}

void Parts_Reset()
{
	s_hTankHits.Clear();
}

/** Only hits on people count, so the many robots of a mission get no hook. */
void Parts_OnClientPutInServer(int client)
{
	if (!IsFakeClient(client))
	{
		SDKHook(client, SDKHook_OnTakeDamageAlive, Parts_OnHit);
		SDKHook(client, SDKHook_OnTakeDamageAlivePost, Parts_OnHurt);
	}
}

void Parts_OnEntityCreated(int entity, const char[] classname)
{
	if (entity > MaxClients && entity < PARTS_EDICTS && StrContains(classname, "obj_") == 0)
	{
		s_iHitBy[entity] = 0;
		SDKHook(entity, SDKHook_OnTakeDamage, Parts_OnBuildingHit);
	}
}

/** A person whose doings count now: not away, not staff's robot, on a server that counts, in a round. */
static bool Parts_Plays(int client)
{
	return Tf2L_IsHuman(client) && !TitanAutoplay_Is(client) && !Titan_IsForcedRobot(client) && !TitanNoPay_Is()
		&& GameRules_GetProp("m_bInWaitingForPlayers") == 0;
}

/** The weapon in the player's hands counts it, for what they did to `other`. */
static void Parts_CountInHands(int client, int other, int type, int add = 1)
{
	if (client != other && Parts_Plays(client) && Parts_Plays(other))
	{
		Parts_CountActive(client, type, add);
	}
}

static void Parts_CountActive(int client, int type, int add)
{
	int i = Weapons_StrangeOf(client, GetEntPropEnt(client, Prop_Send, "m_hActiveWeapon"));
	if (i != -1)
	{
		Counts_Part(client, i, type, add);
	}
}

/* ------------------------------ hits on players ---------------------------- */

public Action Parts_OnHit(int victim, int &attacker, int &inflictor, float &damage, int &damagetype)
{
	Kills_OnHit(victim);
	return Plugin_Continue;
}

public void Parts_OnHurt(int victim, int attacker, int inflictor, float damage, int damagetype, int weapon,
	const float damageForce[3], const float damagePosition[3])
{
	if (damage <= 0.0 || weapon <= MaxClients || attacker <= 0 || attacker > MaxClients || attacker == victim)
	{
		return;
	}
	int i = Weapons_StrangeOf(attacker, weapon);
	if (i == -1 || !Parts_Plays(attacker) || !Parts_Plays(victim) || GetClientTeam(attacker) == GetClientTeam(victim))
	{
		return;
	}
	Counts_Part(attacker, i, TF2L_HITS);
	Counts_Part(attacker, i, TF2L_DAMAGE, Tf2L_Damage(damage, COUNTS_ADD_MAX));
}

/* ----------------------------- help and airblast --------------------------- */

public void Parts_OnHealed(Event event, const char[] name, bool dontBroadcast)
{
	Parts_CountInHands(GetClientOfUserId(event.GetInt("healer")), GetClientOfUserId(event.GetInt("patient")), TF2L_HEALING,
		event.GetInt("amount"));
}

/** Its two players are client numbers, not user ids. */
public void Parts_OnExtinguished(Event event, const char[] name, bool dontBroadcast)
{
	Parts_CountInHands(event.GetInt("healer"), event.GetInt("victim"), TF2L_EXTINGUISHED);
}

/** weaponid 0: a player was pushed away, not a projectile. */
public void Parts_OnDeflected(Event event, const char[] name, bool dontBroadcast)
{
	if (event.GetInt("weaponid") != 0)
	{
		Parts_CountInHands(GetClientOfUserId(event.GetInt("userid")), GetClientOfUserId(event.GetInt("ownerid")), TF2L_REFLECTS);
	}
}

/* --------------------------------- buildings ------------------------------- */

public Action Parts_OnBuildingHit(int entity, int &attacker, int &inflictor, float &damage, int &damagetype, int &weapon,
	float damageForce[3], float damagePosition[3])
{
	if (entity > MaxClients && entity < PARTS_EDICTS)
	{
		s_iHitBy[entity] = Tf2L_IsHuman(attacker) ? GetClientUserId(attacker) : 0;
		s_iHitWeapon[entity] = weapon > MaxClients && IsValidEntity(weapon) ? EntIndexToEntRef(weapon) : INVALID_ENT_REFERENCE;
	}
	return Plugin_Continue;
}

/** For the weapon of the last hit. A Sapper is a building too: TF2 counts it for both parts. */
public void Parts_OnBuildingDestroyed(Event event, const char[] name, bool dontBroadcast)
{
	int building = event.GetInt("index");
	int client = GetClientOfUserId(event.GetInt("attacker"));
	int owner = GetClientOfUserId(event.GetInt("userid"));
	if (building <= MaxClients || building >= PARTS_EDICTS || client == owner || !Parts_Plays(client) || !Parts_Plays(owner)
		|| s_iHitBy[building] != GetClientUserId(client))
	{
		return;
	}
	int i = Weapons_StrangeOf(client, EntRefToEntIndex(s_iHitWeapon[building]));
	if (i == -1)
	{
		return;
	}
	Counts_Part(client, i, TF2L_BUILDINGS);
	if (event.GetInt("objecttype") == PARTS_SAPPER)
	{
		Counts_Part(client, i, TF2L_SAPPERS);
	}
}

/* ----------------------------------- tanks --------------------------------- */

public void Parts_OnNpcHurt(Event event, const char[] name, bool dontBroadcast)
{
	int tank = event.GetInt("entindex");
	int client = GetClientOfUserId(event.GetInt("attacker_player"));
	if (event.GetInt("damageamount") <= 0 || !Tf2L_IsHuman(client) || !Parts_IsTank(tank))
	{
		return;
	}
	int ref = EntIndexToEntRef(tank);
	int user = GetClientUserId(client);
	for (int i = 0; i < s_hTankHits.Length; i++)
	{
		if (s_hTankHits.Get(i, 0) == ref && s_hTankHits.Get(i, 1) == user)
		{
			return;
		}
	}
	s_hTankHits.Set(s_hTankHits.Push(ref), user, 1);
}

/** A tank is gone: destroyed when it has no health left, and then it counts for everyone who hurt it. */
void Parts_OnEntityDestroyed(int entity)
{
	if (s_hTankHits.Length == 0 || !Parts_IsTank(entity))
	{
		return;
	}
	int ref = EntIndexToEntRef(entity);
	bool destroyed = GetEntProp(entity, Prop_Data, "m_iHealth") <= 0;
	for (int i = s_hTankHits.Length - 1; i >= 0; i--)
	{
		if (s_hTankHits.Get(i, 0) != ref)
		{
			continue;
		}
		int client = GetClientOfUserId(s_hTankHits.Get(i, 1));
		s_hTankHits.Erase(i);
		if (destroyed && Parts_Plays(client))
		{
			Parts_CountActive(client, TF2L_TANKS, 1);
		}
	}
}

static bool Parts_IsTank(int entity)
{
	char classname[16];
	return entity > MaxClients && IsValidEntity(entity) && GetEntityClassname(entity, classname, sizeof(classname))
		&& StrEqual(classname, "tank_boss");
}
