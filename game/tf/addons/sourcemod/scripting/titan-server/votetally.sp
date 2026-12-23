// titan-server: the live tally of a vote (which option is winning) shows as hint
// text on every server (#1420), as on the old servers. SourceMod and NativeVotes
// have it built in but switched off; both draw it again while the vote runs, so
// another hint only covers it for a moment. Chat and console progress stay off.

static const char VOTETALLY_CVARS[][] = { "sm_vote_progress_hintbox", "nativevotes_progress_hintbox" };

/** After the configs, which may set them to 0. One log line per map with the live values; -1: not on this server. */
void VoteTally_OnConfigsExecuted()
{
	int value[sizeof(VOTETALLY_CVARS)] = { -1, ... };
	for (int i = 0; i < sizeof(VOTETALLY_CVARS); i++)
	{
		ConVar cv = FindConVar(VOTETALLY_CVARS[i]);
		if (cv != null)
		{
			cv.SetInt(1);
			value[i] = cv.IntValue;
		}
	}
	LogMessage("Vote tally in hint text: %s %d, %s %d", VOTETALLY_CVARS[0], value[0], VOTETALLY_CVARS[1], value[1]);
}
