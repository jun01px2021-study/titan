// titan-chat: chat tips for the bounties and the casino games (#185, #1157). The
// tip rotation (tips_data.sp) has %ARCADE% entries; each one shows the next tip
// below, in the same `command` format (Tips_Format). A tip is skipped while
// the plugin with its command is not loaded on this server (CommandExists).

static const char g_sArcadeTipCommands[][] = { "sm_bounties", "sm_rps", "sm_coinflip", "sm_casino", "sm_setbounty" };

static const char g_sArcadeTips[][] =
{
	"Type `/bounties` to see who has a price on their head, or `/setbounty (amount)` to put one on a player.",
	"Challenge another player to Betrayal Rock, Paper, Scissors for Lucky Coins with `/rpsbet (coins)`, or practise with `/rps`.",
	"Flip a coin for fun with `/coinflip`, or challenge someone for Lucky Coins with `/coinbet (coins)`.",
	"Type `/casino` to open the casino: bounty hunt, rock paper scissors and coinflip.",
	"Kill a player with a bounty to collect every open bounty on them. See the list with `/bounties`."
};

static int g_iArcadeTip;

/** The next bounty or casino tip whose command exists here (at most one full turn). */
void TipsArcade_ShowNext()
{
	for (int tries = 0; tries < sizeof(g_sArcadeTips); tries++)
	{
		int index = g_iArcadeTip;
		g_iArcadeTip = (g_iArcadeTip + 1) % sizeof(g_sArcadeTips);
		if (CommandExists(g_sArcadeTipCommands[index]))
		{
			TipsArcade_Print(g_sArcadeTips[index]);
			return;
		}
	}
}

static void TipsArcade_Print(const char[] text)
{
	char tip[512];
	Tips_Format(text, tip, sizeof(tip));
	for (int client = 1; client <= MaxClients; client++)
	{
		if (Chat_IsHuman(client) && g_Cache[client].tips)
		{
			PrintToChat(client, "\x01%s%s", C_GREY, tip);
		}
	}
}
