// titan-challenges: server notices (legacy Client_CheckChallenge announcements,
// T_ChallengeRewards / T_CheckChallengeSet / T_ChallengeSetRewards messages).
// The server completed the challenge and granted the rewards; this only tells
// the players.
//
// notice `challenges.completed`:
//   { userChallengeId, name, setName, rewards[{label, quality, itemId?, many?, quantity?}],
//     set: { name, rewards[] } | null }
// The reward lines are in rewards.sp.

void Notices_OnChallengeCompleted(int client, JSONObject data)
{
	if (!Challenges_IsHuman(client) || data == null)
	{
		return;
	}
	char name[128], setName[128], who[TITAN_CHAT_NAME_BYTES];
	data.GetString("name", name, sizeof(name));
	data.GetString("setName", setName, sizeof(setName));
	TitanAPI_SanitizeRemoteText(name, sizeof(name));
	TitanAPI_SanitizeRemoteText(setName, sizeof(setName));
	Objective_ChatName(client, who, sizeof(who));

	EmitSoundToClient(client, SND_CHALLENGE_COMPLETE);
	Titan_PrintNamed(0, "%s completed '%s' challenge from the '%s' challenge pack", who, name, setName);
	Rewards_Add(client, data, "rewards", false);

	if (data.HasKey("set") && !data.IsNull("set"))
	{
		JSONObject set = view_as<JSONObject>(data.Get("set"));
		if (set != null)
		{
			char pack[128];
			set.GetString("name", pack, sizeof(pack));
			TitanAPI_SanitizeRemoteText(pack, sizeof(pack));
			Titan_PrintNamed(0, "%s completed '%s' challenge pack", who, pack);
			Rewards_Add(client, set, "rewards", true);
			delete set;
		}
	}

	// The completed challenge leaves the list: drop it locally until the section refetch.
	char id[32];
	data.GetString("userChallengeId", id, sizeof(id));
	ChallengeSlot slot;
	int pos = Cache_Find(client, id, slot);
	if (pos != -1)
	{
		g_hSlots[client].Erase(pos);
	}
	TitanAPI_RefreshPlayer(client, "challenges");
}
