// titan-missions: the duck hunt race (#941 item 5). A flock of bonus ducks
// (the stock bonus duck model, else the target duck) is scattered over free
// nav spots fair to both teams (titan/spots.inc), with a gold outline and a
// marker each. A RED or BLU player who walks over one takes it for the team.
// Taken ducks do not come back, but a duck nobody takes hops to a new spot
// every SQ_DUCK_HOP seconds with a quack. 4 ducks with few players, one
// more for every 3 humans, at most SQ_PICKUP_MAX (8). The race ends when
// the last duck is taken, when one team leads by more than the ducks still
// out, or when the clock (titan_sidequests_ducks_seconds, 90 s) runs out:
// the team with more ducks wins; a tie or no duck fails (sidequest-race.sp).

#define SQ_DUCK_HOP 20.0
#define SQ_DUCK_HOP_STAGGER 2.5 // the ducks hop one by one, not all at once

bool SideQuestDucks_Setup(char[] why, int maxlen)
{
	int want = SideQuest_PickupCount(SideQuest_CountPlaying(), 4, 3, SQ_PICKUP_MAX);
	if (SideQuestPickups_Begin(g_sSqDuckModel, SQ_DUCK_SOUND, want, 0.0) < 3)
	{
		strcopy(why, maxlen, "not enough free spots for the ducks on this map");
		return false;
	}
	SideQuestPickups_Schedule(SQ_DUCK_HOP, SQ_DUCK_HOP_STAGGER);
	strcopy(g_sSqGoal, SQ_GOAL_LEN, "Catch more bonus ducks than the other team");
	return true;
}

int SideQuestDucks_Tick(bool timeUp, char[] status, int maxlen, char[] why, int whyLen)
{
	SideQuestPickups_Due(true, SQ_DUCK_HOP);
	int left = SideQuestPickups_Live();
	char score[40];
	SideQuestRace_Score(score, sizeof(score));
	FormatEx(status, maxlen, "%s, %d %s left", score, left, left == 1 ? "duck" : "ducks");
	int red = RoundToFloor(g_flSqRaceScore[SQ_TEAM_RED]);
	int blu = RoundToFloor(g_flSqRaceScore[SQ_TEAM_BLU]);
	int end = SideQuest_CountRaceEnd(red, blu, left, timeUp);
	if (end == 0)
	{
		return 0;
	}
	return SideQuestRace_Decide(end > 0 ? end : 0, why, whyLen);
}

void SideQuestDucks_Markers()
{
	SideQuestPickups_Markers("Duck");
}
