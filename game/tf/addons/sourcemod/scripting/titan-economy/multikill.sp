// titan-economy: bonus XP for multi-kills (#348). Two, three and four different
// players killed in quick succession (MultiKill_Add, pure.sp) are a double,
// triple and quad kill, each with its own bonus on top of the kill XP. Only
// kills that pay the full `kill` XP count: no bots, zombies, bowling pins, AFK
// players or players in their spawn, and nothing on an idle server.
// The server caps each reason (packages/game-contract/src/domains/economy.ts).

/** Reason, label and base XP of 2, 3 and 4 kills; the XP mirrors ECONOMY_XP_BASE (scripts/game/multikill.test.ts). */
static const char g_sMultiKillReasons[][] = { "doubleKill", "tripleKill", "quadKill" };
static const char g_sMultiKillLabels[][] = { "Double Kill", "Triple Kill", "Quad Kill" };
static const float g_fMultiKillXp[] = { 15.0, 30.0, 45.0 };

static MultiKill g_MultiKill[MAXPLAYERS + 1];
/** The best multi-kill of this frame that chat has yet to show (0 = none), and the XP of all of them. */
static int g_iMultiKillShow[MAXPLAYERS + 1];
static int g_iMultiKillShowXp[MAXPLAYERS + 1];

void MultiKill_Reset(int client)
{
	g_MultiKill[client].count = 0;
	g_MultiKill[client].lastAt = 0.0;
	g_iMultiKillShow[client] = 0;
	g_iMultiKillShowXp[client] = 0;
}

/** A kill on a human that pays kill XP; one on an AFK player pays 0 and does not count here. */
void MultiKill_OnKill(int attacker, int victim, bool afkVictim)
{
	if (afkVictim || !Economy_IsHuman(attacker))
	{
		return;
	}
	int kills = MultiKill_Add(g_MultiKill[attacker], GetClientUserId(victim), GetGameTime());
	if (kills < 2)
	{
		return;
	}
	int xp = Economy_AwardXP(attacker, 0, Awards_Milli(g_fMultiKillXp[kills - 2]), g_sMultiKillReasons[kills - 2], g_sMultiKillLabels[kills - 2]);
	if (xp <= 0)
	{
		return;
	}
	// One rocket can kill four at once: the chat line waits for the last of them.
	if (g_iMultiKillShow[attacker] == 0)
	{
		RequestFrame(Frame_MultiKillChat, GetClientUserId(attacker));
	}
	g_iMultiKillShow[attacker] = kills;
	g_iMultiKillShowXp[attacker] += xp;
}

public void Frame_MultiKillChat(int userid)
{
	int client = GetClientOfUserId(userid);
	if (client == 0 || g_iMultiKillShow[client] < 2)
	{
		return;
	}
	char xp[24];
	Display_Xp(g_iMultiKillShowXp[client], xp, sizeof(xp));
	Titan_PrintPlain(client, "\x07FFD700%s!\x07FFFFFF +%s bonus XP", g_sMultiKillLabels[g_iMultiKillShow[client] - 2], xp);
	g_iMultiKillShow[client] = 0;
	g_iMultiKillShowXp[client] = 0;
}
