// titan-challenges: the lines of the contract summary at round end
// (tests/test-titan-round-summary.sp, titantf/titan#347). Pure: no players, no
// chat, no API.

/** Chat lines of one summary at most. */
#define SUMMARY_LINES 4
/** Goals kept per player and round: every campaign contract (CHALLENGES_MAX) and the others. */
#define SUMMARY_MAX 128

/** What one goal gained since the last summary. `id` stays first: Summary_Merge finds an entry by it. */
enum struct SummaryEntry
{
	char id[80];
	char label[32];    // "Daily Contract"
	char name[64];
	int gained;
	int current;
	int goal;
}

/** Add `entry` to `totals`: summed with the same goal, else on its own. False when the list is full. */
bool Summary_Merge(ArrayList totals, SummaryEntry entry)
{
	int index = totals.FindString(entry.id);
	if (index >= 0)
	{
		SummaryEntry known;
		totals.GetArray(index, known);
		known.gained += entry.gained;
		known.current = entry.current;
		known.goal = entry.goal;
		totals.SetArray(index, known);
		return true;
	}
	if (totals.Length >= SUMMARY_MAX)
	{
		return false;
	}
	totals.PushArray(entry);
	return true;
}

/** How much of its goal an entry gained: 0.5 for 5 of 10. */
float Summary_Share(SummaryEntry entry)
{
	return entry.goal > 0 ? float(entry.gained) / float(entry.goal) : 0.0;
}

/** Largest progress first: the share of the goal, since 500 damage can be less than 3 kills. */
void Summary_Sort(ArrayList totals)
{
	SummaryEntry best, other;
	for (int i = 0; i < totals.Length - 1; i++)
	{
		int first = i;
		totals.GetArray(i, best);
		for (int j = i + 1; j < totals.Length; j++)
		{
			totals.GetArray(j, other);
			if (Summary_Share(other) > Summary_Share(best))
			{
				first = j;
				totals.GetArray(j, best);
			}
		}
		if (first != i)
		{
			totals.SwapAt(i, first);
		}
	}
}

/** Goals told with a line of their own; the last line counts the rest when there are more. */
int Summary_Shown(int count)
{
	return count <= SUMMARY_LINES ? count : SUMMARY_LINES - 1;
}

bool Summary_Done(SummaryEntry entry)
{
	return entry.goal > 0 && entry.current >= entry.goal;
}

/** "Daily Contract 'Get 20 kills' +6 (14/20)", or "… +6, complete". */
void Summary_Line(SummaryEntry entry, char[] out, int maxlen)
{
	char gained[16], current[16], goal[16];
	Titan_FormatNumber(entry.gained, gained, sizeof(gained));
	if (Summary_Done(entry))
	{
		FormatEx(out, maxlen, "%s '%s' +%s, complete", entry.label, entry.name, gained);
		return;
	}
	Titan_FormatNumber(entry.current, current, sizeof(current));
	Titan_FormatNumber(entry.goal, goal, sizeof(goal));
	FormatEx(out, maxlen, "%s '%s' +%s (%s/%s)", entry.label, entry.name, gained, current, goal);
}
