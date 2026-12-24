// What a contract gained this round, for the one summary at round end (titantf/titan#347).
//
// Each plugin that counts progress feeds its own contracts; titan-challenges
// adds them up and tells the player once when a round or an MvM wave ends
// (titan-challenges/summary.sp). Always optional: without titan-challenges
// nothing is kept and nothing is shown.
#if defined _titan_round_summary_included
 #endinput
#endif
#define _titan_round_summary_included

/**
 * `client` gained `gained` points on one goal. `id` tells the goals apart: the
 * same id is added up. `label` is the kind of contract ("Daily Contract"),
 * `name` the clean name of this one, `current` its progress now.
 */
native void TitanSummary_Add(int client, const char[] id, const char[] label, const char[] name, int gained, int current, int goal);

/** TitanSummary_Add, or nothing while titan-challenges is missing. */
stock void Titan_SummaryAdd(int client, const char[] id, const char[] label, const char[] name, int gained, int current, int goal)
{
	if (gained > 0 && GetFeatureStatus(FeatureType_Native, "TitanSummary_Add") == FeatureStatus_Available)
	{
		TitanSummary_Add(client, id, label, name, gained, current, goal);
	}
}

public SharedPlugin __pl_titan_summary = { name = "titan-challenges", file = "titan-challenges.smx", required = 0, };

public void __pl_titan_summary_SetNTVOptional()
{
	MarkNativeAsOptional("TitanSummary_Add");
}
