// titan-missions: the rules of the quiz and the quick kinds (#1588, #1370)
// with no game state: the sums, a word backwards, comparing a typed answer,
// base64 (OpenTDB's encoding) and the panel's goal line of every kind. Needs
// sidequest-rules.sp and sidequest-rules-race.sp first. Tested alone by
// tests/test-titan-missions-sq-quick.sp. Everything here is `stock`.

/** A short sum from three rolls (0 or more): "7 x 8 = ?" into `out`; returns the answer, always a whole number, 0 or more. */
stock int SideQuest_MathShort(int op, int a, int b, char[] out, int maxlen)
{
	int left = a % 90 + 10;
	int right = b % 90 + 10;
	int small = a % 11 + 2;
	int times = b % 11 + 2;
	switch (op % 4)
	{
		case 0:
		{
			FormatEx(out, maxlen, "%d + %d = ?", left, right);
			return left + right;
		}
		case 1:
		{
			right = b % left + 1;
			FormatEx(out, maxlen, "%d - %d = ?", left, right);
			return left - right;
		}
		case 2:
		{
			FormatEx(out, maxlen, "%d x %d = ?", small, times);
			return small * times;
		}
	}
	FormatEx(out, maxlen, "%d / %d = ?", small * times, times);
	return small;
}

/** A sum of three numbers from four rolls; x goes before + and -, as in school. Returns the answer, 0 or more. */
stock int SideQuest_MathLong(int op, int a, int b, int c, char[] out, int maxlen)
{
	int big = a % 90 + 10;
	int small = a % 11 + 2;
	int times = b % 11 + 2;
	switch (op % 4)
	{
		case 0:
		{
			int add = c % 90 + 10;
			FormatEx(out, maxlen, "%d x %d + %d = ?", small, times, add);
			return small * times + add;
		}
		case 1:
		{
			int last = c % 11 + 2;
			FormatEx(out, maxlen, "%d + %d x %d = ?", big, times, last);
			return big + times * last;
		}
		case 2:
		{
			int less = c % (small * times) + 1;
			FormatEx(out, maxlen, "%d x %d - %d = ?", small, times, less);
			return small * times - less;
		}
	}
	int more = b % 90 + 10;
	int less = c % big + 1;
	FormatEx(out, maxlen, "%d + %d - %d = ?", big, more, less);
	return big + more - less;
}

/** `text` backwards (plain letters only, as the word lists are). */
stock void SideQuest_Reverse(const char[] text, char[] out, int maxlen)
{
	int length = strlen(text);
	if (length > maxlen - 1)
	{
		length = maxlen - 1;
	}
	for (int i = 0; i < length; i++)
	{
		out[i] = text[length - 1 - i];
	}
	out[length] = '\0';
}

/** A kind answered in the menu (sidequest-ask.sp): the quiz and the memory kinds. */
stock bool SideQuest_IsMenuKind(int kind)
{
	return kind == SQ_KIND_QUIZ || (kind >= SQ_KIND_MEMORY && kind <= SQ_KIND_SENTENCE);
}

/** The objective of the quiz or a quick kind; `what` as in "answer the sum in chat". With one team nobody has to be first (#1663). */
stock void SideQuest_AskGoal(bool race, const char[] what, char[] out, int maxlen)
{
	FormatEx(out, maxlen, race ? "Be the first to %s" : "%s before time runs out", what);
	out[0] = CharToUpper(out[0]);
}

/**
 * With one team playing (#1663): 1 won, once all `players` did it or, when it
 * is `over`, at least one did; -1 over and nobody did; 0 still running.
 */
stock int SideQuest_CoopResult(int done, int players, bool over)
{
	if (done > 0 && (over || done >= players))
	{
		return 1;
	}
	return over ? -1 : 0;
}

/** A chat line that is the answer: quotes and spaces around it and capitals do not matter. */
stock bool SideQuest_SameAnswer(const char[] typed, const char[] answer)
{
	char said[160];
	strcopy(said, sizeof(said), typed);
	StripQuotes(said);
	TrimString(said);
	return answer[0] != '\0' && StrEqual(said, answer, false);
}

/** Standard base64 into `out` (text, NUL-terminated); padding and white space are skipped. Returns the bytes written. */
stock int SideQuest_DecodeBase64(const char[] input, char[] out, int maxlen)
{
	int buffer = 0;
	int bits = 0;
	int written = 0;
	for (int i = 0; input[i] != '\0'; i++)
	{
		int c = input[i];
		int value;
		if (c >= 'A' && c <= 'Z')
		{
			value = c - 'A';
		}
		else if (c >= 'a' && c <= 'z')
		{
			value = c - 'a' + 26;
		}
		else if (c >= '0' && c <= '9')
		{
			value = c - '0' + 52;
		}
		else if (c == '+')
		{
			value = 62;
		}
		else if (c == '/')
		{
			value = 63;
		}
		else
		{
			continue;
		}
		buffer = ((buffer & 0xFFFF) << 6) | value;
		bits += 6;
		if (bits >= 8)
		{
			bits -= 8;
			if (written < maxlen - 1)
			{
				out[written++] = (buffer >> bits) & 0xFF;
			}
		}
	}
	out[written] = '\0';
	return written;
}

/**
 * The panel's goal line with the player count (#1588), as the goal contract's
 * "Goal 500 (18 players)": a number where the kind has one (`goal`), else
 * what wins it. `race`: RED and BLU both play for it.
 */
stock void SideQuest_GoalLine(int kind, float goal, bool race, const char[] players, char[] out, int maxlen)
{
	switch (kind)
	{
		case SQ_KIND_DESTROY, SQ_KIND_CRITS:
		{
			FormatEx(out, maxlen, "Goal %d (%s)", RoundToCeil(goal), players);
		}
		case SQ_KIND_CRATE:
		{
			FormatEx(out, maxlen, "Goal %d s (%s)", RoundToCeil(goal), players);
		}
		case SQ_KIND_CART, SQ_KIND_CAPTURE, SQ_KIND_ESCORT, SQ_KIND_EXTRACT, SQ_KIND_DEFUSE, SQ_KIND_SUPPLY, SQ_KIND_MEDIC:
		{
			// Full-width: a "%" in the side panel reads as a key bind (#1307).
			FormatEx(out, maxlen, "Goal 100％ (%s)", players);
		}
		case SQ_KIND_HOTZONE, SQ_KIND_GOLDRUSH, SQ_KIND_DUCKS, SQ_KIND_WAGER, SQ_KIND_PUMPKIN:
		{
			FormatEx(out, maxlen, "Goal: %s (%s)", kind == SQ_KIND_HOTZONE ? "hold it longest" : "score the most", players);
		}
		case SQ_KIND_LINE:
		{
			// As a race: the first team with this many players over the line.
			if (race)
			{
				FormatEx(out, maxlen, "Goal %d (%s)", RoundToCeil(goal), players);
			}
			else
			{
				FormatEx(out, maxlen, "Goal: hold to the end (%s)", players);
			}
		}
		case SQ_KIND_PROTECT, SQ_KIND_DEFEND, SQ_KIND_LASTSTAND, SQ_KIND_FORT:
		{
			FormatEx(out, maxlen, "Goal: %s (%s)", race ? "outlast them" : "hold to the end", players);
		}
		case SQ_KIND_NOUPGRADES:
		{
			FormatEx(out, maxlen, "Goal: win the wave (%s)", players);
		}
		case SQ_KIND_MONEY:
		{
			FormatEx(out, maxlen, "Goal: every pack (%s)", players);
		}
		case SQ_KIND_SIMON:
		{
			FormatEx(out, maxlen, "Goal: every call (%s)", players);
		}
		default:
		{
			FormatEx(out, maxlen, "Goal: %s (%s)", race ? "be first" : "in time", players);
		}
	}
}
