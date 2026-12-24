// titan-missions: AFK players in team contracts (#1957). The one place that
// says who may hold a role: a human who is not AFK (TitanAfk_Is, the state
// that puts "AFK | " on a name), players with input in the last SQ_ROLE_IDLE
// seconds first. A holder who goes AFK hands the role to a teammate, or drops
// the briefcase, but not within SQ_ROLE_HURT seconds of taking damage. A team
// with only AFK players has nobody to play: a contract that needs it does not
// start, and a running one is called off with no loss. The rules are in
// sidequest-afk-rules.sp.

static float s_flSqRoleInput[MAXPLAYERS + 1]; // game time of the last input seen, 0 unseen
static int s_iSqRoleButtons[MAXPLAYERS + 1];
static float s_flSqRoleAngles[MAXPLAYERS + 1][3];
static float s_flSqRoleHurt[MAXPLAYERS + 1];  // game time of the last damage taken, 0 none

void SideQuestRole_Init()
{
	HookEvent("player_hurt", SideQuestRole_OnHurt);
	CreateTimer(1.0, SideQuestRole_InputTimer, _, TIMER_REPEAT);
	LogMessage("Team contract roles: AFK players get none and hand theirs over, and a team that is all AFK stops the contract with no loss; goals do not count them (#1957)");
}

void SideQuestRole_OnMapStart()
{
	for (int client = 0; client <= MaxClients; client++)
	{
		SideQuestRole_OnClientDisconnect(client);
	}
}

void SideQuestRole_OnClientDisconnect(int client)
{
	s_flSqRoleInput[client] = 0.0;
	s_iSqRoleButtons[client] = 0;
	s_flSqRoleHurt[client] = 0.0;
}

public void SideQuestRole_OnHurt(Event event, const char[] name, bool dontBroadcast)
{
	s_flSqRoleHurt[GetClientOfUserId(event.GetInt("userid"))] = GetGameTime();
}

/** Once a second: a human whose buttons or aim changed is playing now. */
public Action SideQuestRole_InputTimer(Handle timer)
{
	float now = GetGameTime();
	float angles[3];
	for (int client = 1; client <= MaxClients; client++)
	{
		if (!QL_IsHuman(client))
		{
			s_flSqRoleInput[client] = 0.0;
			continue;
		}
		int buttons = GetClientButtons(client);
		GetClientEyeAngles(client, angles);
		if (s_flSqRoleInput[client] <= 0.0 || s_flSqRoleInput[client] > now || buttons != s_iSqRoleButtons[client]
			|| FloatAbs(angles[0] - s_flSqRoleAngles[client][0]) > 0.5 || FloatAbs(angles[1] - s_flSqRoleAngles[client][1]) > 0.5)
		{
			s_flSqRoleInput[client] = now;
		}
		s_iSqRoleButtons[client] = buttons;
		s_flSqRoleAngles[client] = angles;
	}
	return Plugin_Continue;
}

/** SQ_ROLE_* of `client`; bots and AFK players are SQ_ROLE_NEVER. */
int SideQuestRole_Rank(int client)
{
	if (!QL_IsHuman(client) || g_bSqBot[client])
	{
		return SQ_ROLE_NEVER;
	}
	return SideQuest_RoleRank(TitanAfk_Is(client), SideQuest_LastStandIdle(GetGameTime(), s_flSqRoleInput[client], SQ_ROLE_IDLE));
}

/** A random player of `team` for a role, never `skip`, `living`: only one who is alive; 0 when all are AFK or gone. */
int SideQuestRole_Pick(int team, int skip, bool living)
{
	int clients[MAXPLAYERS + 1];
	int ranks[MAXPLAYERS + 1];
	int count = 0;
	for (int client = 1; client <= MaxClients; client++)
	{
		int rank = client == skip ? SQ_ROLE_NEVER : SideQuestRole_Rank(client);
		if (rank != SQ_ROLE_NEVER && GetClientTeam(client) == team && (!living || IsPlayerAlive(client)))
		{
			clients[count] = client;
			ranks[count++] = rank;
		}
	}
	return SideQuest_RolePick(clients, ranks, count, GetRandomInt(0, 9999));
}

static bool SideQuestRole_IsHurt(int client)
{
	return SideQuest_RoleHurt(GetGameTime(), s_flSqRoleHurt[client]);
}

/** Must `client` give up the role they hold now? */
bool SideQuestRole_Leaves(int client)
{
	return SideQuest_RoleLeaves(TitanAfk_Is(client), SideQuestRole_IsHurt(client));
}

/** Everyone reads who the marked player of a last stand is now (the last one went AFK). */
void SideQuestRole_TellMarked(int client)
{
	char label[8];
	char name[TITAN_CHAT_NAME_BYTES];
	SideQuest_TeamLabel(GetClientTeam(client), label, sizeof(label));
	QL_FormatName(client, name, sizeof(name));
	Titan_PrintNamed(0, "%sTEAM CONTRACT\x01: %s\x01 is the new marked player of %s.", QL_COLOR_MYTHIC, name, label);
}

/** AFK humans on `team`. */
static int SideQuestRole_Away(int team)
{
	int count = 0;
	for (int client = 1; client <= MaxClients; client++)
	{
		if (QL_IsHuman(client) && GetClientTeam(client) == team && TitanAfk_Is(client))
		{
			count++;
		}
	}
	return count;
}

/** Humans on `team`, AFK or not. */
int SideQuestRole_Humans(int team)
{
	return SideQuest_CountTeam(team) + SideQuestRole_Away(team);
}

/** The player of `team` who holds a role in the running contract, 0 when none. */
static int SideQuestRole_Holder(int team)
{
	switch (g_iSqKind)
	{
		case SQ_KIND_KING:
		{
			return SideQuestKing_Get(team);
		}
		case SQ_KIND_TARGET:
		{
			return SideQuestTarget_Get(team);
		}
		case SQ_KIND_WANTED:
		{
			int client = SideQuestWanted_Get();
			return client != 0 && GetClientTeam(client) == team ? client : 0;
		}
		case SQ_KIND_LASTSTAND:
		{
			int client = g_bSqRace ? SideQuestDuel_Marked(team) : SideQuestLastStand_Marked();
			return client != 0 && GetClientTeam(client) == team ? client : 0;
		}
	}
	return 0;
}

/**
 * Is a team g_iSqKind needs all AFK, so it must not start or go on? `why`
 * names it. `running`: not while that team's holder of a role was just hurt,
 * so nobody goes AFK to dodge a loss.
 */
bool SideQuestRole_AllAfk(bool running, char[] why, int maxlen)
{
	int active[4];
	int afk[4];
	for (int team = SQ_TEAM_RED; team <= SQ_TEAM_BLU; team++)
	{
		active[team] = SideQuest_CountTeam(team);
		afk[team] = SideQuestRole_Away(team);
	}
	int stops = SideQuest_AfkStops(g_bSqRace, g_bSqCoop, g_iSqTeam, active, afk);
	if (stops == 0)
	{
		return false;
	}
	if (stops != SQ_TEAM_RED && stops != SQ_TEAM_BLU)
	{
		strcopy(why, maxlen, "every player is AFK");
		return true;
	}
	if (running)
	{
		int holder = SideQuestRole_Holder(stops);
		if (holder != 0 && SideQuestRole_IsHurt(holder))
		{
			return false;
		}
	}
	char label[8];
	SideQuest_TeamLabel(stops, label, sizeof(label));
	FormatEx(why, maxlen, "every %s player is AFK", label);
	return true;
}
