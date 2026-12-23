// titan-missions: the one random pool of team contract kinds (#1588, #1370):
// how often each kind is drawn and the draw itself, with no game state. A set
// of kinds is a bool per kind (there are more kinds than bits in an int).
// Needs sidequest-rules.sp first. Tested alone by
// tests/test-titan-missions-sidequests.sp. Everything here is `stock`.

#define SQ_WEIGHT_NORMAL 100
#define SQ_WEIGHT_QUICK 25 // thirteen quick kinds together come up like about three others
#define SQ_WEIGHT_MOST 1000

/** The weight of `kind` in the random draw unless titan_sidequests_weights says otherwise; 0 is never drawn. */
stock int SideQuest_DefaultWeight(int kind)
{
	if (kind == SQ_KIND_CRITS)
	{
		return 0; // full or mini crits for a team is a staff start
	}
	return kind >= SQ_KIND_TYPEWORD && kind <= SQ_KIND_REVERSE ? SQ_WEIGHT_QUICK : SQ_WEIGHT_NORMAL;
}

/**
 * "quiz=200,math=0" to one weight a kind (0 to 1000), the default for a kind
 * the list does not name. Unknown names and entries without "=" are left out.
 */
stock void SideQuest_ParseWeights(const char[] list, int weights[SQ_KIND_COUNT])
{
	for (int kind = 0; kind < SQ_KIND_COUNT; kind++)
	{
		weights[kind] = SideQuest_DefaultWeight(kind);
	}
	char parts[SQ_KIND_COUNT + 3][28];
	char pair[2][16];
	int count = ExplodeString(list, ",", parts, sizeof(parts), sizeof(parts[]));
	for (int i = 0; i < count; i++)
	{
		if (ExplodeString(parts[i], "=", pair, sizeof(pair), sizeof(pair[])) != 2)
		{
			continue;
		}
		TrimString(pair[0]);
		TrimString(pair[1]);
		int kind = SideQuest_KindFromId(pair[0]);
		if (kind != SQ_KIND_NONE)
		{
			int weight = StringToInt(pair[1]);
			weights[kind] = weight < 0 ? 0 : (weight > SQ_WEIGHT_MOST ? SQ_WEIGHT_MOST : weight);
		}
	}
}

/**
 * One of the kinds in `feasible`, never `last`: the same kind never runs
 * twice in a row. A kind of weight 200 comes up twice as often as one of 100;
 * weight 0 never does. `roll` (any number) picks. SQ_KIND_NONE when none.
 */
stock int SideQuest_PickKind(const bool feasible[SQ_KIND_COUNT], const int weights[SQ_KIND_COUNT], int last, int roll)
{
	int total = 0;
	for (int kind = 0; kind < SQ_KIND_COUNT; kind++)
	{
		if (feasible[kind] && kind != last)
		{
			total += weights[kind];
		}
	}
	if (total <= 0)
	{
		return SQ_KIND_NONE;
	}
	int at = (roll < 0 ? -(roll + 1) : roll) % total;
	for (int kind = 0; kind < SQ_KIND_COUNT; kind++)
	{
		if (!feasible[kind] || kind == last)
		{
			continue;
		}
		if (at < weights[kind])
		{
			return kind;
		}
		at -= weights[kind];
	}
	return SQ_KIND_NONE;
}
