// titan-challenges: reward lines waiting to be shown (tests/test-titan-plural.sp).
// Two challenges that pay the same item within a moment make one line with the
// sum, not the same line twice (#1463).

/** One reward line. `itemId` and `many` are empty for a reward that cannot be summed. */
enum struct RewardLine
{
	char itemId[32];
	char quality[32];
	char label[128];   // "2 Epic Mystery Boxes", as the server wrote it
	char many[128];    // "Epic Mystery Boxes", for a sum of several rewards
	int quantity;
	int payouts;       // how many challenges paid it
	bool setBonus;
}

/** Add `line` to `lines`: summed with the same item from the same kind of payout, else on its own. */
void Rewards_Merge(ArrayList lines, RewardLine line)
{
	RewardLine other;
	for (int i = 0; line.itemId[0] != '\0' && line.many[0] != '\0' && i < lines.Length; i++)
	{
		lines.GetArray(i, other);
		if (other.setBonus == line.setBonus && StrEqual(other.itemId, line.itemId))
		{
			other.quantity += line.quantity;
			other.payouts += line.payouts;
			lines.SetArray(i, other);
			return;
		}
	}
	lines.PushArray(line);
}
