// titan-missions: the capture side quest as a real TF2 control point (#1277).
// Pure rules (no game calls), so tests/test-titan-missions-sidequests-capture.sp
// includes them. Progress is 0 to 100 percent:
//   - only the quest team on the point: it rises, faster with more cappers as
//     in TF2 (1, 1.5, 1.83, 2.08 ... times for 1, 2, 3, 4 cappers; a Scout
//     counts twice), and one capper takes the full capture time;
//   - both teams on it: paused (contested);
//   - only the enemy on it: it is blocked and reverted at the enemy's speed;
//   - nobody on it: it slowly reverts, the full bar in SQ_CAPTURE_DETERIORATE
//     seconds (TF2's mp_capdeteriorate_time).

#define SQ_CAPTURE_MOST_CAPPERS 8    // more cappers than this add no speed
#define SQ_CAPTURE_DETERIORATE 90.0  // seconds an empty point takes to revert from 100 to 0

/** TF2's capture speed for `cappers` players: 1 + 1/2 + ... + 1/n (at most SQ_CAPTURE_MOST_CAPPERS), 0 for none. */
stock float SideQuest_CaptureRate(int cappers)
{
	if (cappers > SQ_CAPTURE_MOST_CAPPERS)
	{
		cappers = SQ_CAPTURE_MOST_CAPPERS;
	}
	float rate = 0.0;
	for (int i = 1; i <= cappers; i++)
	{
		rate += 1.0 / float(i);
	}
	return rate;
}

/**
 * One step of the capture: `percent` (0 to 100) after `elapsed` seconds with
 * `cappers` of the quest team (Scouts counted twice) and `enemies` on the
 * point. `seconds` is the time one capper needs for the full capture.
 */
stock float SideQuest_CapturePercentStep(float percent, int cappers, int enemies, float seconds, float elapsed)
{
	float speed = seconds > 0.0 ? 100.0 / seconds : 100.0;
	if (cappers > 0 && enemies == 0)
	{
		percent += speed * SideQuest_CaptureRate(cappers) * elapsed;
	}
	else if (cappers == 0 && enemies > 0)
	{
		percent -= speed * SideQuest_CaptureRate(enemies) * elapsed;
	}
	else if (cappers == 0)
	{
		percent -= 100.0 / SQ_CAPTURE_DETERIORATE * elapsed;
	}
	if (percent < 0.0)
	{
		return 0.0;
	}
	return percent > 100.0 ? 100.0 : percent;
}

/** What the capture is doing now, for the status line: 1 capturing, 0 paused (contested), -1 reverting, -2 idle at 0. */
stock int SideQuest_CaptureState(float percent, int cappers, int enemies)
{
	if (cappers > 0)
	{
		return enemies > 0 ? 0 : 1;
	}
	return percent > 0.0 ? -1 : -2;
}
