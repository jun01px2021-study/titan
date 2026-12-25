// titan-mvm: where !buffs is off because there are no upgrades (#2006, buffs.sp): on maps without an upgrade
// station, and in missions that keep the station switched off. A station that is only closed while a wave runs
// was seen working before, so the menu stays on.

static bool s_bBuffsTouching[MAXPLAYERS + 1]; // in an upgrade station
static bool s_bBuffsStationWorks;             // it was seen working in this mission
static bool s_bBuffsStationOff;               // it was tried and is switched off
static char s_sBuffsPopfile[PLATFORM_MAX_PATH];

void BuffsStation_Init()
{
	HookEntityOutput("func_upgradestation", "OnStartTouch", Buffs_OnStation);
	HookEntityOutput("func_upgradestation", "OnEndTouch", Buffs_OnStationLeft);
}

void BuffsStation_Reset()
{
	s_bBuffsStationWorks = false;
	s_bBuffsStationOff = false;
	s_sBuffsPopfile[0] = '\0';
}

void BuffsStation_Forget(int client)
{
	s_bBuffsTouching[client] = false;
}

bool BuffsStation_On()
{
	return (s_bBuffsStationWorks || !s_bBuffsStationOff) && FindEntityByClassname(-1, "func_upgradestation") != -1;
}

/** TF2 does not say if a station is switched off, but a player in one that works is in its zone. */
public void Buffs_OnStation(const char[] output, int caller, int activator, float delay)
{
	if (Buffs_IsBuyer(activator))
	{
		s_bBuffsTouching[activator] = true;
		CreateTimer(0.5, Timer_BuffsStation, GetClientUserId(activator), TIMER_FLAG_NO_MAPCHANGE);
	}
}

public void Buffs_OnStationLeft(const char[] output, int caller, int activator, float delay)
{
	if (activator > 0 && activator <= MaxClients)
	{
		s_bBuffsTouching[activator] = false;
	}
}

public Action Timer_BuffsStation(Handle timer, any userId)
{
	int client = GetClientOfUserId(userId);
	if (client == 0 || !Buffs_IsBuyer(client) || !IsPlayerAlive(client) || !s_bBuffsTouching[client]
		|| !HasEntProp(client, Prop_Send, "m_bInUpgradeZone"))
	{
		return Plugin_Stop;
	}
	if (GetEntProp(client, Prop_Send, "m_bInUpgradeZone") != 0)
	{
		s_bBuffsStationWorks = true;
	}
	else if (!s_bBuffsStationWorks && !s_bBuffsStationOff)
	{
		s_bBuffsStationOff = true;
		LogMessage("buffs: off, this mission has its upgrade station switched off");
	}
	return Plugin_Stop;
}

/** Another mission can switch the station on or off. */
void BuffsStation_CheckMission()
{
	char popfile[PLATFORM_MAX_PATH];
	Mvm_Popfile(popfile, sizeof(popfile));
	if (popfile[0] != '\0' && !StrEqual(popfile, s_sBuffsPopfile))
	{
		strcopy(s_sBuffsPopfile, sizeof(s_sBuffsPopfile), popfile);
		s_bBuffsStationWorks = false;
		s_bBuffsStationOff = false;
	}
}
