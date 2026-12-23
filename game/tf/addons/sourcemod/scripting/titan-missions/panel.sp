// titan-missions: the one side panel of every team contract (#1588): the goal
// contract (hud.sp), the side objectives, the races, target elimination, the
// quiz and the quick kinds (sidequest-hud.sp) all draw this block.

/**
 * "Team Contracts", time left, reward, a blank line, objective, goal with the
 * player count, progress and a blank line that keeps the next block apart
 * (#889). `id` names the reward. Key hint safe: no "%", whole UTF-8 (#1307).
 */
void TeamPanel_Build(char[] out, int maxlen, const char[] when, const char[] id, const char[] objective, const char[] goal, const char[] progress)
{
	char reward[48] = "";
	Contract_RewardText(id, reward, sizeof(reward));
	FormatEx(out, maxlen, TEAM_CONTRACTS_HEADER ... "%s\nReward: %s\n \n%s\n%s\n%s\n \n", when, reward, objective, goal, progress);
	Titan_HintSafe(out, maxlen);
}
