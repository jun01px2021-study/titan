// titan-mvm: a dispenser slowly refills the shells and rockets of a sentry next to it, in MvM only
// (#1929). In TF2 only wrench hits do that, and a hit spends the Engineer's metal on shells first, so
// a sentry that never stops firing runs out of rockets. A wrench hit still gives far more.
//
// Every REFILL_SECONDS each sentry of a human that is not full gets a few shells, and a rocket at
// level 3, from the best dispenser of its team within REFILL_RADIUS (sentry-refill-pure.sp). The
// dispenser range upgrade does not count, and more dispensers do not give more. It costs no metal,
// like the ammo a dispenser gives to players. Left out: robots' sentries, disposable sentries (a
// wrench does not fill those either) and buildings that are carried, being built or sapped. An
// Amplifier (Amplifier.sp) is a dispenser that is switched off, so it gives nothing.
//
// titan-mvm.sp calls SentryRefill_Init.

void SentryRefill_Init()
{
	CreateTimer(REFILL_SECONDS, Timer_SentryRefill, _, TIMER_REPEAT);
}

public Action Timer_SentryRefill(Handle timer)
{
	if (!Mvm_Playing())
	{
		return Plugin_Continue;
	}
	int sentry = -1;
	while ((sentry = FindEntityByClassname(sentry, "obj_sentrygun")) != -1)
	{
		if (SentryRefill_Works(sentry) && GetEntProp(sentry, Prop_Send, "m_bDisposableBuilding") == 0
			&& Mvm_IsHuman(GetEntPropEnt(sentry, Prop_Send, "m_hBuilder")))
		{
			SentryRefill_Fill(sentry);
		}
	}
	return Plugin_Continue;
}

/** A building that stands and is on: a sapper, the Short Circuit's orb and the Amplifier switch it off. */
static bool SentryRefill_Works(int building)
{
	return GetEntProp(building, Prop_Send, "m_bPlacing") == 0 && GetEntProp(building, Prop_Send, "m_bCarried") == 0
		&& GetEntProp(building, Prop_Send, "m_bBuilding") == 0 && GetEntProp(building, Prop_Send, "m_bDisabled") == 0;
}

static void SentryRefill_Fill(int sentry)
{
	int level = GetEntProp(sentry, Prop_Send, "m_iUpgradeLevel");
	int shells = GetEntProp(sentry, Prop_Send, "m_iAmmoShells");
	int rockets = GetEntProp(sentry, Prop_Send, "m_iAmmoRockets");
	int maxShells, maxRockets;
	SentryRefill_Room(sentry, level, maxShells, maxRockets);
	bool full = shells >= maxShells && (Refill_Rockets(level) == 0 || rockets >= maxRockets);
	int dispenser = full ? 0 : SentryRefill_Dispenser(sentry);
	if (dispenser == 0)
	{
		return;
	}
	SetEntProp(sentry, Prop_Send, "m_iAmmoShells", Refill_After(shells, maxShells, Refill_Shells(dispenser)));
	SetEntProp(sentry, Prop_Send, "m_iAmmoRockets", Refill_After(rockets, maxRockets, Refill_Rockets(level)));
}

/**
 * How much the sentry holds: its ammo upgrade makes it more. TF2 does not name the two numbers, but each
 * one follows its ammo in memory: shells, most shells, rockets, most rockets. If the two ammo numbers are
 * not that far apart, TF2 has changed and its own amounts count.
 */
static void SentryRefill_Room(int sentry, int level, int &maxShells, int &maxRockets)
{
	maxShells = Refill_StockShells(level);
	maxRockets = REFILL_MAX_ROCKETS;
	int shells = GetEntSendPropOffs(sentry, "m_iAmmoShells", true);
	int rockets = GetEntSendPropOffs(sentry, "m_iAmmoRockets", true);
	if (shells > 0 && rockets == shells + 8)
	{
		maxShells = Refill_Max(GetEntData(sentry, shells + 4), maxShells);
		maxRockets = Refill_Max(GetEntData(sentry, rockets + 4), maxRockets);
	}
}

/** The level of the best dispenser close to the sentry, 0 for none. */
static int SentryRefill_Dispenser(int sentry)
{
	int team = GetEntProp(sentry, Prop_Send, "m_iTeamNum");
	float at[3], from[3];
	GetEntPropVector(sentry, Prop_Data, "m_vecAbsOrigin", at);
	int best = 0;
	int dispenser = -1;
	while ((dispenser = FindEntityByClassname(dispenser, "obj_dispenser")) != -1)
	{
		if (GetEntProp(dispenser, Prop_Send, "m_iTeamNum") != team || !SentryRefill_Works(dispenser))
		{
			continue;
		}
		GetEntPropVector(dispenser, Prop_Data, "m_vecAbsOrigin", from);
		int level = GetEntProp(dispenser, Prop_Send, "m_iUpgradeLevel");
		if (level > best && GetVectorDistance(at, from) <= REFILL_RADIUS)
		{
			best = level;
		}
	}
	return best;
}
