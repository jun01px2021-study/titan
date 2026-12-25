// titan-cosmetics: pure rules of the taunt slots (titantf/titan#2014). No game
// state in here: tests/test-titan-cosmetics-search.sp runs it.

/** Slots of each class: `!taunt 1` to `!taunt 8`. */
#define TAUNT_SLOTS 8

/** The slot that was typed: 1 to 8. 0 for anything else: a higher number is a TF2 item, a word is a name. */
stock int TauntSlots_Number(const char[] typed)
{
	int slot = typed[0] - '0';
	return slot >= 1 && slot <= TAUNT_SLOTS && typed[1] == '\0' ? slot : 0;
}

/** "Peace Out [Scout]" without its class: the panel has only taunts of the class being played. */
stock void TauntSlots_Name(char[] out, int maxlen, const char[] label)
{
	strcopy(out, maxlen, label);
	int at = StrContains(out, " [");
	if (at > 0)
	{
		out[at] = '\0';
	}
}
