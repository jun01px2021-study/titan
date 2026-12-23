// titan-missions: every hit on a Defend the Fort contract's fort (#1742, #1290).
// The engine's damage never lands; the hook here decides what a hit takes off
// our own health (sidequest-fort.sp), and tells the attacker:
//   a hit that counts  TF2's damage number and hit sound (npc_hurt, to the
//                      attacker alone, as other plugins count that event), a
//                      metal sound at the fort
//   a hit that does not  a short chat reason: their own fort, setup, or the most
//                      a fort loses in a second is reached
// Two kinds of weapon never tell the engine that they hit a prop, so we help:
//   flames             stop just short of a prop and never touch it; while a
//                      flamethrower burns and points at the fort in reach, we
//                      make the hits, at TF2's own pace
//   arrows, bolts, the Dragon's Fury and the Righteous Bison  stop at a prop
//                      without a hit; we make the hit when they touch the fort
// The log says when a fort lost its next tenth, and at the end what each fort
// lost to players, by weapon.

#define SQ_FORT_HIT_SOUND "physics/metal/metal_box_impact_bullet1.wav"
#define SQ_FORT_HIT_SOUND_GAP 0.2 // at most one metal sound a fort in this time
#define SQ_FORT_TELL_GAP 8.0      // at most one reason a player in this time
#define SQ_FORT_WEAPONS 40        // weapons a fort's log line keeps apart
#define SQ_FORT_WEAPON_LEN 40
#define SQ_FORT_SHOT_DAMAGE 45.0   // a shot whose own damage we cannot read, times the server's damage factor
#define SQ_FORT_SHOT_MOST 1000000.0
#define SQ_FORT_FLAME_GAP 0.1
#define SQ_FORT_FLAME_DAMAGE 17.3  // TF2's 13 every 0.075 seconds, times the server's damage factor
#define SQ_FORT_FLAME_REACH 330.0
#define SQ_FORT_FLAME_WIDTH 12.0
#define SQ_FORT_NUMBER_MOST 32767 // npc_hurt sends its numbers in 16 bits

static bool s_bSqFortPlaced[4];       // its last log line is still to come
static float s_flSqFortSoundAt[4];
static float s_flSqFortToldAt[MAXPLAYERS + 1];
static bool s_bSqFortToldCap[MAXPLAYERS + 1];
static float s_flSqFortByPlayers[4];  // health lost to players, their buildings and TFBots
static int s_iSqFortHits[4];
static int s_iSqFortRefused[4][SQ_FORT_HIT_KINDS];
static int s_iSqFortTenth[4];
static char s_sSqFortWeapon[4][SQ_FORT_WEAPONS][SQ_FORT_WEAPON_LEN];
static float s_flSqFortWeaponHurt[4][SQ_FORT_WEAPONS];
static Handle s_hSqFortFlames;

void SideQuestFortHits_OnMapStart()
{
	PrecacheSound(SQ_FORT_HIT_SOUND, true);
	s_hSqFortFlames = null; // the map's end stopped it
}

/** Every weapon can hurt this entity, and SideQuestFort_OnHurt decides what a hit does. */
void SideQuestFortHits_Hook(int fort)
{
	SetEntProp(fort, Prop_Data, "m_takedamage", 2);
	SDKHook(fort, SDKHook_OnTakeDamage, SideQuestFort_OnHurt);
}

/** While the contract runs: the shots that stop at a prop without a hit. */
void SideQuestFortHits_OnEntityCreated(int entity, const char[] classname)
{
	if (g_iSqKind != SQ_KIND_FORT || entity <= MaxClients || strncmp(classname, "tf_projectile_", 14) != 0)
	{
		return;
	}
	if (StrEqual(classname[14], "arrow") || StrEqual(classname[14], "healing_bolt") || StrEqual(classname[14], "balloffire")
		|| StrEqual(classname[14], "energy_ring"))
	{
		SDKHook(entity, SDKHook_StartTouch, SideQuestFort_OnShotTouch);
	}
}

/** The damage of a shot: TF2 keeps it right after m_iDeflected; the Bison's has no such field. */
static float SideQuestFort_ShotDamage(int shot)
{
	float damage = 0.0;
	if (HasEntProp(shot, Prop_Send, "m_iDeflected"))
	{
		damage = GetEntDataFloat(shot, GetEntSendPropOffs(shot, "m_iDeflected", true) + 4);
	}
	return damage >= 1.0 && damage <= SQ_FORT_SHOT_MOST ? damage : SQ_FORT_SHOT_DAMAGE * (g_flSqFortFactor > 1.0 ? g_flSqFortFactor : 1.0);
}

/** A shot touches something: on a fort it is a hit like any other, once. */
public Action SideQuestFort_OnShotTouch(int shot, int other)
{
	if (SideQuestFort_TeamOf(other) == 0)
	{
		return Plugin_Continue;
	}
	SDKUnhook(shot, SDKHook_StartTouch, SideQuestFort_OnShotTouch);
	int attacker = GetEntPropEnt(shot, Prop_Send, "m_hOwnerEntity");
	int inflictor = shot;
	int weapon = HasEntProp(shot, Prop_Send, "m_hLauncher") ? GetEntPropEnt(shot, Prop_Send, "m_hLauncher") : -1;
	float damage = SideQuestFort_ShotDamage(shot);
	int type = DMG_GENERIC;
	float force[3];
	float at[3];
	SideQuestFort_OnHurt(other, attacker, inflictor, damage, type, weapon, force, at);
	return Plugin_Continue;
}

/** Flames go through players and stop at everything else. */
public bool SideQuestFort_FlameFilter(int entity, int mask)
{
	return entity == 0 || entity > MaxClients;
}

/** The fort the flames of `client` reach, 0 for none. */
static int SideQuestFort_InFlames(int client)
{
	static const float mins[3] = { -SQ_FORT_FLAME_WIDTH, -SQ_FORT_FLAME_WIDTH, -SQ_FORT_FLAME_WIDTH };
	static const float maxs[3] = { SQ_FORT_FLAME_WIDTH, SQ_FORT_FLAME_WIDTH, SQ_FORT_FLAME_WIDTH };
	float eye[3];
	float angles[3];
	float to[3];
	GetClientEyePosition(client, eye);
	GetClientEyeAngles(client, angles);
	GetAngleVectors(angles, to, NULL_VECTOR, NULL_VECTOR);
	ScaleVector(to, SQ_FORT_FLAME_REACH);
	AddVectors(eye, to, to);
	TR_TraceRayFilter(eye, to, MASK_SOLID, RayType_EndPoint, SideQuestFort_FlameFilter);
	int hit = TR_DidHit() ? TR_GetEntityIndex() : 0;
	if (SideQuestFort_TeamOf(hit) == 0)
	{
		TR_TraceHullFilter(eye, to, mins, maxs, MASK_SOLID, SideQuestFort_FlameFilter);
		hit = TR_DidHit() ? TR_GetEntityIndex() : 0;
	}
	return SideQuestFort_TeamOf(hit) != 0 ? hit : 0;
}

/** While a fort stands: every burning flamethrower that points at one hurts it. */
public Action SideQuestFort_FlameTimer(Handle timer)
{
	if (!s_bSqFortPlaced[SQ_TEAM_RED] && !s_bSqFortPlaced[SQ_TEAM_BLU])
	{
		s_hSqFortFlames = null;
		return Plugin_Stop;
	}
	char name[32];
	float none[3];
	for (int client = 1; client <= MaxClients; client++)
	{
		if (!IsClientInGame(client) || !IsPlayerAlive(client))
		{
			continue;
		}
		int weapon = GetEntPropEnt(client, Prop_Send, "m_hActiveWeapon");
		if (weapon <= MaxClients || !GetEntityClassname(weapon, name, sizeof(name)) || !StrEqual(name, "tf_weapon_flamethrower"))
		{
			continue;
		}
		int burning = GetEntProp(weapon, Prop_Send, "m_iWeaponState"); // 1 starts, 2 burns, 3 is the airblast
		if (burning != 1 && burning != 2)
		{
			continue;
		}
		int fort = SideQuestFort_InFlames(client);
		if (fort != 0)
		{
			int attacker = client;
			int inflictor = weapon;
			int type = DMG_BURN;
			float damage = SQ_FORT_FLAME_DAMAGE * (g_flSqFortFactor > 1.0 ? g_flSqFortFactor : 1.0);
			SideQuestFort_OnHurt(fort, attacker, inflictor, damage, type, weapon, none, none);
		}
	}
	return Plugin_Continue;
}

/** A new fort: nothing lost, nobody told. */
void SideQuestFortHits_Reset(int team)
{
	if (s_hSqFortFlames == null)
	{
		s_hSqFortFlames = CreateTimer(SQ_FORT_FLAME_GAP, SideQuestFort_FlameTimer, _, TIMER_REPEAT | TIMER_FLAG_NO_MAPCHANGE);
	}
	s_bSqFortPlaced[team] = true;
	s_flSqFortSoundAt[team] = 0.0;
	s_flSqFortByPlayers[team] = 0.0;
	s_iSqFortHits[team] = 0;
	s_iSqFortTenth[team] = 10;
	for (int kind = 0; kind < SQ_FORT_HIT_KINDS; kind++)
	{
		s_iSqFortRefused[team][kind] = 0;
	}
	for (int i = 0; i < SQ_FORT_WEAPONS; i++)
	{
		s_sSqFortWeapon[team][i][0] = '\0';
		s_flSqFortWeaponHurt[team][i] = 0.0;
	}
	for (int client = 0; client <= MaxClients; client++)
	{
		s_flSqFortToldAt[client] = 0.0;
		s_bSqFortToldCap[client] = false;
	}
}

/** The team whose fort `fort` is, 0 when it is none of ours. */
static int SideQuestFort_TeamOf(int fort)
{
	for (int team = SQ_TEAM_RED; team <= SQ_TEAM_BLU; team++)
	{
		if (g_iSqFortRef[team] != INVALID_ENT_REFERENCE && EntRefToEntIndex(g_iSqFortRef[team]) == fort)
		{
			return team;
		}
	}
	return 0;
}

/** The team of a player, a building or a projectile (0 for the world and for our own NPCs). */
static int SideQuestFort_SourceTeam(int entity)
{
	if (entity >= 1 && entity <= MaxClients)
	{
		return IsClientInGame(entity) && !g_bSqBot[entity] ? GetClientTeam(entity) : 0;
	}
	if (entity > MaxClients && IsValidEntity(entity) && HasEntProp(entity, Prop_Send, "m_iTeamNum"))
	{
		return GetEntProp(entity, Prop_Send, "m_iTeamNum");
	}
	return 0;
}

/** The player behind a hit: the attacker, or the Engineer whose building did it; 0 for nobody. */
static int SideQuestFort_Player(int entity)
{
	if (entity > MaxClients && IsValidEntity(entity) && HasEntProp(entity, Prop_Send, "m_hBuilder"))
	{
		entity = GetEntPropEnt(entity, Prop_Send, "m_hBuilder");
	}
	return entity >= 1 && entity <= MaxClients && IsClientInGame(entity) && !g_bSqBot[entity] ? entity : 0;
}

/** Takes `amount` off `team`'s fort; the tick sees it fall (never inside a damage hook). */
void SideQuestFort_Hurt(int team, float amount)
{
	if (amount <= 0.0 || g_flSqFortHealth[team] <= 0.0)
	{
		return;
	}
	g_flSqFortHealth[team] -= amount;
	if (g_flSqFortHealth[team] < 0.0)
	{
		g_flSqFortHealth[team] = 0.0;
	}
	g_flSqFortHitAt[team] = GetGameTime();
}

/** TF2's own damage number and hit sound for `client` (each player's settings decide how they look and sound). */
static void SideQuestFort_ShowHit(int client, int fort, int team, int take)
{
	if (IsFakeClient(client))
	{
		return;
	}
	Event hurt = CreateEvent("npc_hurt", true);
	if (hurt == null)
	{
		return;
	}
	int left = RoundToCeil(g_flSqFortHealth[team]);
	hurt.SetInt("entindex", fort);
	hurt.SetInt("health", left > SQ_FORT_NUMBER_MOST ? SQ_FORT_NUMBER_MOST : left);
	hurt.SetInt("attacker_player", GetClientUserId(client));
	hurt.SetInt("damageamount", take > SQ_FORT_NUMBER_MOST ? SQ_FORT_NUMBER_MOST : take);
	hurt.FireToClient(client);
	hurt.Cancel();
}

/** Why a hit does nothing, in chat; at most one line in SQ_FORT_TELL_GAP seconds, the cap once a fort. */
static void SideQuestFort_TellWhy(int client, int why)
{
	float now = GetGameTime();
	if (client == 0 || IsFakeClient(client) || (s_flSqFortToldAt[client] > 0.0 && now - s_flSqFortToldAt[client] < SQ_FORT_TELL_GAP)
		|| (why == SQ_FORT_HIT_CAP && s_bSqFortToldCap[client]))
	{
		return;
	}
	s_flSqFortToldAt[client] = now;
	switch (why)
	{
		case SQ_FORT_HIT_OWN:
		{
			if (g_bSqRace)
			{
				char label[8];
				SideQuest_TeamLabel(SideQuest_Enemy(GetClientTeam(client)), label, sizeof(label));
				Titan_PrintPlain(client, "No damage: this is your own fort. Attack the %s fort.", label);
			}
			else
			{
				Titan_PrintPlain(client, "No damage: this is your own fort. Defend it.");
			}
		}
		case SQ_FORT_HIT_SETUP:
		{
			Titan_PrintPlain(client, "No damage: the fort can't be hurt during setup.");
		}
		case SQ_FORT_HIT_CAP:
		{
			s_bSqFortToldCap[client] = true;
			Titan_PrintPlain(client, "The fort loses at most %d percent a second. Keep hitting it!", RoundToNearest(g_cvSqFortSecondCap.FloatValue));
		}
	}
}

/** The weapon of a hit for the log: the weapon's class, else the class of what hit it (a sentry, a rocket). */
static void SideQuestFort_WeaponName(int weapon, int inflictor, char[] out, int maxlen)
{
	if (weapon > MaxClients && IsValidEntity(weapon))
	{
		GetEntityClassname(weapon, out, maxlen);
	}
	else if (inflictor > MaxClients && IsValidEntity(inflictor))
	{
		GetEntityClassname(inflictor, out, maxlen);
	}
	else
	{
		strcopy(out, maxlen, "other");
	}
}

/** Counts a hit for the log. */
static void SideQuestFort_Count(int team, int take, int weapon, int inflictor)
{
	char name[SQ_FORT_WEAPON_LEN];
	SideQuestFort_WeaponName(weapon, inflictor, name, sizeof(name));
	s_flSqFortByPlayers[team] += float(take);
	s_iSqFortHits[team]++;
	int slot = 0;
	while (slot < SQ_FORT_WEAPONS - 1 && s_sSqFortWeapon[team][slot][0] != '\0' && !StrEqual(s_sSqFortWeapon[team][slot], name))
	{
		slot++;
	}
	if (s_sSqFortWeapon[team][slot][0] == '\0')
	{
		strcopy(s_sSqFortWeapon[team][slot], SQ_FORT_WEAPON_LEN, name);
	}
	s_flSqFortWeaponHurt[team][slot] += float(take);
}

/**
 * Engine damage never lands. The other team's damage (players, buildings,
 * projectiles, robots) comes off our health, capped a hit and a second; the
 * fort's own team and the world never hurt it, nor anything during setup.
 */
public Action SideQuestFort_OnHurt(int victim, int &attacker, int &inflictor, float &damage, int &damagetype, int &weapon, float damageForce[3], float damagePosition[3])
{
	int team = SideQuestFort_TeamOf(victim);
	if (g_iSqKind != SQ_KIND_FORT || team == 0 || g_flSqFortHealth[team] <= 0.0 || damage <= 0.0)
	{
		return Plugin_Handled;
	}
	int source = SideQuestFort_SourceTeam(attacker);
	if (source == 0)
	{
		source = SideQuestFort_SourceTeam(inflictor);
	}
	int client = SideQuestFort_Player(attacker);
	if (client == 0)
	{
		client = SideQuestFort_Player(inflictor);
	}
	int why = SideQuest_FortHitKind(source, team, g_bSqFortLive);
	if (why != SQ_FORT_HIT_COUNTS)
	{
		s_iSqFortRefused[team][why]++;
		SideQuestFort_TellWhy(client, why);
		return Plugin_Handled;
	}
	float now = GetGameTime();
	if (now - g_flSqFortSecondAt[team] >= 1.0)
	{
		g_flSqFortSecondAt[team] = now;
		g_flSqFortSecondHurt[team] = 0.0;
	}
	float secondCap = g_cvSqFortSecondCap.FloatValue / 100.0;
	float room = secondCap > 0.0 ? float(g_iSqFortMost) * secondCap - g_flSqFortSecondHurt[team] : -1.0;
	if (secondCap > 0.0 && room < 0.0)
	{
		room = 0.0;
	}
	int take = SideQuest_FortHit(damage, g_iSqFortMost, g_cvSqFortHitCap.FloatValue / 100.0, room);
	if (take <= 0)
	{
		s_iSqFortRefused[team][SQ_FORT_HIT_CAP]++;
		SideQuestFort_TellWhy(client, SQ_FORT_HIT_CAP);
		return Plugin_Handled;
	}
	g_flSqFortSecondHurt[team] += float(take);
	SideQuestFort_Hurt(team, float(take));
	SideQuestFort_Count(team, take, weapon, inflictor);
	if (now - s_flSqFortSoundAt[team] >= SQ_FORT_HIT_SOUND_GAP)
	{
		s_flSqFortSoundAt[team] = now;
		EmitSoundToAll(SQ_FORT_HIT_SOUND, victim, SNDCHAN_BODY, _, _, 0.6);
	}
	if (client != 0)
	{
		SideQuestFort_ShowHit(client, victim, team, take);
		if (g_bSqRace)
		{
			g_bSqContributor[client] = true; // paid only when the attacker's team wins the race
		}
	}
	return Plugin_Handled;
}

/** Every tick: a log line when the fort lost its next tenth. */
void SideQuestFortHits_Tick(int team)
{
	int tenth = SideQuest_FortTenth(g_flSqFortHealth[team], g_iSqFortMost);
	if (tenth < s_iSqFortTenth[team])
	{
		s_iSqFortTenth[team] = tenth;
		LogMessage("Team contract fort: team %d's fort is down to %d percent, %.0f HP lost to players in %d hits", team,
			SideQuest_Percent(g_flSqFortHealth[team], float(g_iSqFortMost)), s_flSqFortByPlayers[team], s_iSqFortHits[team]);
	}
}

/** The end: what players took off each fort, with which weapons, and the hits that did nothing. */
void SideQuestFortHits_Report(int team)
{
	if (!s_bSqFortPlaced[team])
	{
		return;
	}
	s_bSqFortPlaced[team] = false;
	char list[1600];
	char one[SQ_FORT_WEAPON_LEN + 16];
	for (int i = 0; i < SQ_FORT_WEAPONS && s_sSqFortWeapon[team][i][0] != '\0'; i++)
	{
		FormatEx(one, sizeof(one), "%s%s %.0f", i > 0 ? ", " : "", s_sSqFortWeapon[team][i], s_flSqFortWeaponHurt[team][i]);
		StrCat(list, sizeof(list), one);
	}
	LogMessage("Team contract fort: team %d's fort ends with %.0f of %d HP, lost %.0f to players in %d hits (%s); hits without damage: %d by its own team, %d in setup, %d over the cap",
		team, g_flSqFortHealth[team], g_iSqFortMost, s_flSqFortByPlayers[team], s_iSqFortHits[team], list[0] != '\0' ? list : "none",
		s_iSqFortRefused[team][SQ_FORT_HIT_OWN], s_iSqFortRefused[team][SQ_FORT_HIT_SETUP], s_iSqFortRefused[team][SQ_FORT_HIT_CAP]);
}
