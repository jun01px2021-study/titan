// titan-legends: on MvM a legend is a support robot (#1840). TF2 keeps every
// robot a wave group spawned in that group's list of living robots, and the
// group's next robots (WaitBetweenSpawnsAfterDeath), the groups after it
// (WaitForAllDead) and the end of the wave wait until that list is empty: a
// legend made from a wave robot held all three back for as long as it lived.
// - Released: at promotion TF2's own CPopulationManager::OnPlayerKilled takes
//   the robot off its group's list. That is all this function does; the
//   robot's credits are counted at its real death, as before.
// - Shown under Support: a free entry of the wave bar (tf_objective_resource)
//   gets the icon of the legend's class with the support and giant flags. TF2
//   rewrites the bar now and then, so each power tick puts it back.
// - The wave ends with its last normal robot. TF2 then makes every robot left
//   kill itself: a legend's death by that is no kill (MvmSupport_OnPlayerDeath,
//   before the loot and weapon hooks), it leaves with the wave.
// - The last robot of a wave never becomes the wave's legend: the wave would
//   end at once. A legend made from it anyway (an admin, an egg) stays in its
//   group and leaves as before #1840 (mvm-boss.sp MvmBoss_Tick).
// Log lines, both with "(#1840)":
//   "Legends: Legend <n> <name> (slot <s>) is a support robot: released from its wave group yes, wave bar entry <i>, wave robots left <x>"
//   "Legends: Legend <n> <name> (slot <s>) out for <t> s of wave <w>: <x> robots spawned meanwhile, <y> times with every other robot dead, <how it ended>"

/** TF2's names of the class icons, by TFClassType (materials/hud/leaderboard_class_*). */
static const char s_sClassIcons[][] = {"", "scout", "sniper", "soldier", "demo", "medic", "heavy", "pyro", "spy", "engineer"};

static Handle s_hPopKilled;                    // CPopulationManager::OnPlayerKilled
static bool s_bReleased[MAX_LEGENDS_ACTIVE];   // no wave group waits for it
static bool s_bWithWave[MAX_LEGENDS_ACTIVE];   // it leaves because the wave ended
static int s_iEntry[MAX_LEGENDS_ACTIVE] = {-1, ...}; // its wave bar entry (0 to 23), -1 none
static float s_fSince[MAX_LEGENDS_ACTIVE];     // when it was promoted, 0 not on MvM
static int s_iSpawns[MAX_LEGENDS_ACTIVE];      // other robots that spawned while it was out
static int s_iFresh[MAX_LEGENDS_ACTIVE];       // ... of these, with no other robot alive

/** Legends_LoadGameData. */
void MvmSupport_LoadGameData(GameData conf)
{
	StartPrepSDKCall(SDKCall_Entity);
	if (PrepSDKCall_SetFromConf(conf, SDKConf_Signature, "CPopulationManager::OnPlayerKilled"))
	{
		PrepSDKCall_AddParameter(SDKType_CBasePlayer, SDKPass_Pointer);
		s_hPopKilled = EndPrepSDKCall();
	}
}

/** OnPluginStart, before every other player_death hook. */
void MvmSupport_Init()
{
	HookEvent("player_death", MvmSupport_OnPlayerDeath, EventHookMode_Pre);
	HookEvent("player_spawn", MvmSupport_OnPlayerSpawn);
	if (s_hPopKilled == null)
	{
		LogError("titan-legends: CPopulationManager::OnPlayerKilled not found: an MvM wave still waits for its legend (#1840)");
		return;
	}
	LogMessage("legends: on MvM a Legend is a support robot, no group and no wave waits for it (#1840)");
}

/** Spawn_CanPromote: the wave has at most one robot left, so it would end with this promotion. */
bool MvmSupport_LastRobot()
{
	if (!Legends_IsMvM())
	{
		return false;
	}
	int left = MvmBoss_WaveLeft();
	return left == 0 || left == 1;
}

/** MvmBoss_Promoted on MvM; `left`: the wave's robots with this one, `onBar`: its old icon stayed on the wave bar. */
void MvmSupport_Promoted(int client, int slot, int left, bool onBar)
{
	s_bReleased[slot] = false;
	s_bWithWave[slot] = false;
	s_iEntry[slot] = -1;
	s_iSpawns[slot] = 0;
	s_iFresh[slot] = 0;
	s_fSince[slot] = GetGameTime();
	int populator = left > 1 && s_hPopKilled != null ? FindEntityByClassname(-1, "info_populator") : -1;
	if (populator != -1)
	{
		SDKCall(s_hPopKilled, populator, client);
		s_bReleased[slot] = true;
		if (!onBar)
		{
			MvmSupport_Show(slot);
		}
	}
	LogMessage("Legends: Legend %s %s (slot %d) is %s robot: released from its wave group %s, wave bar entry %d, wave robots left %d (#1840)",
		g_Boss[slot].numeral, g_Boss[slot].name, slot, s_bReleased[slot] ? "a support" : "still a wave", s_bReleased[slot] ? "yes" : "no",
		s_iEntry[slot], MvmBoss_WaveLeft());
}

/** Nothing in the wave waits for the legend of `slot`. */
bool MvmSupport_Released(int slot)
{
	return s_bReleased[slot];
}

/** MvmBoss_Tick while a wave runs: TF2 rewrote the wave bar, its entry goes back on. */
void MvmSupport_Tick(int slot)
{
	if (s_bReleased[slot] && s_iEntry[slot] != -1 && !MvmSupport_Holds(slot, s_iEntry[slot]))
	{
		MvmSupport_Show(slot);
	}
}

/** Spawn_Clear, while g_Boss and g_iBoss still hold it: its wave bar entry goes, and one log line of its wave. */
void MvmSupport_Cleared(int slot, bool leaving)
{
	if (s_fSince[slot] == 0.0)
	{
		return;
	}
	int entry = s_iEntry[slot];
	if (entry != -1 && MvmSupport_Holds(slot, entry))
	{
		MvmSupport_Write(entry, leaving ? "-" : "", 0);
	}
	if (!leaving)
	{
		LogMessage("Legends: Legend %s %s (slot %d) out for %.0f s of wave %d: %d robots spawned meanwhile, %d times with every other robot dead, %s (#1840)",
			g_Boss[slot].numeral, g_Boss[slot].name, slot, GetGameTime() - s_fSince[slot], MvmSupport_Wave(), s_iSpawns[slot], s_iFresh[slot],
			s_bWithWave[slot] ? "the wave ended with it alive" : "it was killed or removed, or the wave was lost");
	}
	s_fSince[slot] = 0.0;
	s_iEntry[slot] = -1;
	s_bReleased[slot] = false;
	s_bWithWave[slot] = false;
}

/**
 * A legend killed itself with no fatal hit scored: TF2 does that to every robot
 * left when a wave ends (or an admin slew it). No kill, loot or weapon: it leaves.
 */
public Action MvmSupport_OnPlayerDeath(Event event, const char[] name, bool dontBroadcast)
{
	int slot = Legends_SlotOfUserId(event.GetInt("userid"));
	if (slot == -1 || !Legends_IsMvM() || event.GetInt("customkill") != TF_CUSTOM_SUICIDE
		|| (event.GetInt("death_flags") & TF_DEATHFLAG_DEADRINGER) != 0 || g_iBossFatalRemaining[slot] != -1)
	{
		return Plugin_Continue;
	}
	s_bWithWave[slot] = MvmBoss_WaveLeft() <= 0;
	Fight_Despawn(slot, s_bWithWave[slot] ? "leaves with the last of the wave" : "has left the fight", true);
	return Plugin_Continue;
}

/** Counts for the log line: robots that came while a legend was out, and when only legends were alive. */
public void MvmSupport_OnPlayerSpawn(Event event, const char[] name, bool dontBroadcast)
{
	int client = GetClientOfUserId(event.GetInt("userid"));
	if (client == 0 || !Legends_IsMvM() || Legends_ActiveCount() == 0 || !MvmSupport_IsRobot(client))
	{
		return;
	}
	bool fresh = true;
	for (int other = 1; other <= MaxClients && fresh; other++)
	{
		fresh = other == client || !MvmSupport_IsRobot(other);
	}
	for (int slot = 0; slot < MAX_LEGENDS_ACTIVE; slot++)
	{
		if (g_iBoss[slot] != 0 && s_fSince[slot] != 0.0)
		{
			s_iSpawns[slot]++;
			s_iFresh[slot] += fresh ? 1 : 0;
		}
	}
}

/** A living robot of the robots' side that is no legend. */
static bool MvmSupport_IsRobot(int client)
{
	return IsClientInGame(client) && IsFakeClient(client) && IsPlayerAlive(client)
		&& GetClientTeam(client) == Legends_RobotTeam() && !Legends_IsLegend(client);
}

static int MvmSupport_Wave()
{
	int resource = MvmBoss_Resource();
	return resource != -1 && HasEntProp(resource, Prop_Send, "m_nMannVsMachineWaveCount")
		? GetEntProp(resource, Prop_Send, "m_nMannVsMachineWaveCount") : 0;
}

/* ------------------------------- the wave bar ------------------------------- */

static void MvmSupport_Icon(int slot, char[] icon, int maxlen)
{
	int cls = g_Boss[slot].classType;
	strcopy(icon, maxlen, s_sClassIcons[cls > 0 && cls < sizeof(s_sClassIcons) ? cls : 0]);
}

/** Splits entry `entry` into its half of the bar and the index in it. False without a wave bar. */
static bool MvmSupport_Split(int resource, int entry, int &half, int &index)
{
	int size = GetEntPropArraySize(resource, Prop_Send, "m_nMannVsMachineWaveClassCounts");
	if (size <= 0)
	{
		return false;
	}
	half = entry / size;
	index = entry % size;
	return half < 2;
}

/** The count and flags of entry `entry`, and its icon. False when there is no such entry. */
static bool MvmSupport_Read(int entry, char[] icon, int maxlen, int &count, int &flags)
{
	int resource = MvmBoss_Resource(), half, index;
	char prop[48];
	if (resource == -1 || !MvmSupport_Split(resource, entry, half, index))
	{
		return false;
	}
	MvmBoss_Prop("m_nMannVsMachineWaveClassCounts", half, prop, sizeof(prop));
	if (!HasEntProp(resource, Prop_Send, prop))
	{
		return false;
	}
	count = GetEntProp(resource, Prop_Send, prop, 4, index);
	MvmBoss_Prop("m_nMannVsMachineWaveClassFlags", half, prop, sizeof(prop));
	flags = GetEntProp(resource, Prop_Send, prop, 4, index);
	MvmBoss_Prop("m_iszMannVsMachineWaveClassNames", half, prop, sizeof(prop));
	icon[0] = '\0';
	if (HasEntProp(resource, Prop_Data, prop))
	{
		GetEntPropString(resource, Prop_Data, prop, icon, maxlen, index);
	}
	return true;
}

/** Writes entry `entry`: one robot of `icon` ("-" leaves the icon) with `flags`, or none with flags 0. */
static void MvmSupport_Write(int entry, const char[] icon, int flags)
{
	int resource = MvmBoss_Resource(), half, index;
	if (resource == -1 || !MvmSupport_Split(resource, entry, half, index))
	{
		return;
	}
	char prop[48], code[160];
	if (!StrEqual(icon, "-"))
	{
		// An array of the game's own strings: SourceMod cannot write it, the map script can.
		MvmBoss_Prop("m_iszMannVsMachineWaveClassNames", half, prop, sizeof(prop));
		FormatEx(code, sizeof(code), "NetProps.SetPropStringArray(self, \"%s\", \"%s\", %d)", prop, icon, index);
		SetVariantString(code);
		AcceptEntityInput(resource, "RunScriptCode");
	}
	MvmBoss_Prop("m_nMannVsMachineWaveClassFlags", half, prop, sizeof(prop));
	SetEntProp(resource, Prop_Send, prop, flags, 4, index);
	MvmBoss_Prop("m_nMannVsMachineWaveClassCounts", half, prop, sizeof(prop));
	SetEntProp(resource, Prop_Send, prop, flags != 0 ? 1 : 0, 4, index);
	MvmBoss_Prop("m_bMannVsMachineWaveClassActive", half, prop, sizeof(prop));
	if (HasEntProp(resource, Prop_Send, prop))
	{
		SetEntProp(resource, Prop_Send, prop, flags != 0 ? 1 : 0, 1, index);
	}
}

/** Entry `entry` still is the one of the legend of `slot`. */
static bool MvmSupport_Holds(int slot, int entry)
{
	char icon[16], shown[64];
	int count, flags;
	MvmSupport_Icon(slot, icon, sizeof(icon));
	return MvmSupport_Read(entry, shown, sizeof(shown), count, flags)
		&& count == 1 && flags == (MVMBOSS_FLAG_SUPPORT | MVMBOSS_FLAG_MINIBOSS) && StrEqual(shown, icon);
}

/** The legend of `slot` into the first free entry of the wave bar (none free: it is not shown there). */
static void MvmSupport_Show(int slot)
{
	char icon[16], shown[64];
	int count, flags;
	s_iEntry[slot] = -1;
	MvmSupport_Icon(slot, icon, sizeof(icon));
	for (int entry = 0; icon[0] != '\0' && MvmSupport_Read(entry, shown, sizeof(shown), count, flags); entry++)
	{
		if (flags == 0) // TF2 clears an unused entry's flags, not its count
		{
			MvmSupport_Write(entry, icon, MVMBOSS_FLAG_SUPPORT | MVMBOSS_FLAG_MINIBOSS);
			s_iEntry[slot] = MvmSupport_Holds(slot, entry) ? entry : -1;
			return;
		}
	}
}
