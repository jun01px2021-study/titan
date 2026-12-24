// The progress hint of contracts (titantf/titan#1558): the kind of contract first,
// so a player with several knows which one moved, then its name and its numbers.
//   Daily Contract: Get 10 kills +1 [3/10]
// Several of one kind name the kind once:
//   Campaign Contract: Boss Hunter +1 [3/10]
//   Eliminate Robots +1 [6,599/30,000]
// The game draws 127 characters of a hint (TITAN_LIMIT_HINT). The numbers are the
// point of a line, so only the names get shorter, and of two names that start the
// same the shared middle goes: "Eliminate Robots...II)". Lines that still do not
// fit show in the next hint, whole, TITAN_HINT_NEXT seconds later or first in the
// hint of the next progress.
//
// Titan_HintAdd collects the lines of all contracts, Titan_HintShow shows them. A
// line without a name (plain text) is never shortened, so any list of lines works.
#if defined _titan_common_contract_hint_included
 #endinput
#endif
#define _titan_common_contract_hint_included

#include <titan/common/fit>

/** Room for the lines of one hint before they are shortened, with their marks. */
#define TITAN_HINT_ROOM 1024
/** Longest name a line keeps before it is shortened to fit. */
#define TITAN_HINT_NAME 160
/** A name is at least this long, or its line waits for the next hint. */
#define TITAN_HINT_SHORT 14
/** Bytes of the start a name keeps when its middle is cut. */
#define TITAN_HINT_HEAD 6
/** Most lines in one hint. */
#define TITAN_HINT_LINES 16
/** Seconds until the lines that did not fit show. */
#define TITAN_HINT_NEXT 4.0

enum struct TitanHintLine
{
	char label[48];
	char name[TITAN_HINT_NAME]; // the whole text of a plain line
	char tail[64];
	bool plain;                 // never shortened, no label
	bool fresh;                 // of this progress, not left over from the hint before
}

/** `text` cut in place to at most `bytes` bytes: whole characters, "..." at the end when it was longer. */
stock void Titan_HintCut(char[] text, int bytes)
{
	int len = strlen(text);
	if (len <= bytes)
	{
		return;
	}
	int kept = Titan_FitKept(text, 0, len, bytes);
	strcopy(text[kept], 4, kept > 0 ? "..." : "");
}

/** "<label>: <name><tail>", with a mark around the name: show it with Titan_HintShow. */
stock void Titan_ContractText(char[] out, int maxlen, const char[] label, const char[] name, const char[] tail)
{
	char title[TITAN_HINT_NAME];
	strcopy(title, sizeof(title), name);
	ReplaceString(title, sizeof(title), "\n", " ");
	// Two spaces in one of two names would count as their difference.
	while (ReplaceString(title, sizeof(title), "  ", " ") > 0)
	{
	}
	TrimString(title);
	int room = maxlen - 5 - strlen(label) - strlen(tail);
	Titan_HintCut(title, room < sizeof(title) - 1 ? room : sizeof(title) - 1);
	FormatEx(out, maxlen, "%s: " ... FIT_NAME ... "%s", label, title, tail);
}

/** One progress line: "<label>: <name> +<added> [<have>/<goal>]". */
stock void Titan_ContractLine(char[] out, int maxlen, const char[] label, const char[] name,
	const char[] added, const char[] have, const char[] goal)
{
	char tail[64];
	FormatEx(tail, sizeof(tail), " +%s [%s/%s]", added, have, goal);
	Titan_ContractText(out, maxlen, label, name, tail);
}

/** Adds one or more whole lines to a hint of TITAN_HINT_ROOM. False, and nothing added, when there is no room. */
stock bool Titan_HintAdd(char[] hint, int maxlen, const char[] line)
{
	int size = strlen(hint) + strlen(line) + (hint[0] != '\0' ? 1 : 0);
	if (line[0] == '\0' || size >= maxlen)
	{
		return false;
	}
	if (hint[0] != '\0')
	{
		StrCat(hint, maxlen, "\n");
	}
	StrCat(hint, maxlen, line);
	return true;
}

/** One collected line as its parts. Changes `row`. */
stock void Titan_HintParse(char[] row, TitanHintLine line)
{
	int mark = FindCharInString(row, TITAN_FIT_MARK_NAME);
	int end = FindCharInString(row, TITAN_FIT_MARK_END);
	line.fresh = true;
	line.plain = mark < 2 || end < mark;
	line.label[0] = '\0';
	line.tail[0] = '\0';
	if (line.plain)
	{
		strcopy(line.name, sizeof(TitanHintLine::name), row);
		return;
	}
	strcopy(line.tail, sizeof(TitanHintLine::tail), row[end + 1]);
	row[end] = '\0';
	strcopy(line.name, sizeof(TitanHintLine::name), row[mark + 1]);
	row[mark - 2] = '\0'; // the ": " after the label
	strcopy(line.label, sizeof(TitanHintLine::label), row);
}

/** Are these lines of the same contract? One name can have several goals. */
stock bool Titan_HintSame(const TitanHintLine a, const TitanHintLine b)
{
	if (a.plain != b.plain || !StrEqual(a.label, b.label) || !StrEqual(a.name, b.name))
	{
		return false;
	}
	int goalA = FindCharInString(a.tail, '/');
	int goalB = FindCharInString(b.tail, '/');
	return StrEqual(a.tail[goalA < 0 ? 0 : goalA], b.tail[goalB < 0 ? 0 : goalB]);
}

/**
 * Puts a line in the list: in the place of the older line of the same contract
 * that did not fit before, else behind the last one of its kind.
 */
stock void Titan_HintPut(ArrayList lines, const TitanHintLine line)
{
	TitanHintLine other;
	int count = lines.Length;
	int at = count;
	for (int i = 0; i < count; i++)
	{
		lines.GetArray(i, other, sizeof(other));
		if (!other.fresh && Titan_HintSame(line, other))
		{
			lines.SetArray(i, line, sizeof(line));
			return;
		}
		if (other.plain == line.plain && StrEqual(other.label, line.label))
		{
			at = i + 1;
		}
	}
	if (at >= count)
	{
		lines.PushArray(line, sizeof(line));
		return;
	}
	lines.ShiftUp(at);
	lines.SetArray(at, line, sizeof(line));
}

/** Adds the collected lines of `hint` to the list. */
stock void Titan_HintRead(const char[] hint, ArrayList lines)
{
	char row[256];
	TitanHintLine line;
	int from = 0;
	while (hint[from] != '\0')
	{
		int end = from;
		while (hint[end] != '\0' && hint[end] != '\n')
		{
			end++;
		}
		int size = end - from + 1;
		strcopy(row, size < sizeof(row) ? size : sizeof(row), hint[from]);
		from = hint[end] == '\n' ? end + 1 : end;
		if (row[0] != '\0')
		{
			Titan_HintParse(row, line);
			Titan_HintPut(lines, line);
		}
	}
}

/** The first byte where `name` differs from the other name of the list it is most alike; 0 with no other name. */
stock int Titan_HintShared(ArrayList lines, const char[] name)
{
	TitanHintLine other;
	int shared = 0;
	for (int i = 0; i < lines.Length; i++)
	{
		lines.GetArray(i, other, sizeof(other));
		if (other.plain || StrEqual(other.name, name))
		{
			continue;
		}
		int same = 0;
		while (name[same] != '\0' && name[same] == other.name[same])
		{
			same++;
		}
		if (same > shared)
		{
			shared = same;
		}
	}
	return shared;
}

/**
 * `name` in at most `cap` bytes. Its end is cut, or its middle when that would
 * hide where it differs from another name (`shared`, Titan_HintShared).
 */
stock void Titan_HintShorten(char[] name, int maxlen, int cap, int shared)
{
	int len = strlen(name);
	if (len <= cap)
	{
		return;
	}
	int room = cap - 3;
	int least = room / 2 < TITAN_HINT_HEAD ? room / 2 : TITAN_HINT_HEAD;
	// From the word that differs.
	int from = shared;
	while (from > 0 && name[from - 1] != ' ' && name[from - 1] != '(')
	{
		from--;
	}
	if (from == 0)
	{
		from = shared;
		while (from > 0 && (name[from] & 0xC0) == 0x80)
		{
			from--;
		}
	}
	if (shared + 3 <= room || least < 1 || from <= least)
	{
		Titan_HintCut(name, cap);
		return;
	}
	char tail[TITAN_HINT_NAME];
	strcopy(tail, sizeof(tail), name[from]);
	Titan_HintCut(tail, room - least);
	int head = room - strlen(tail);
	if (head > from)
	{
		head = from;
	}
	int kept = Titan_FitKept(name, 0, len, head + 3);
	name[kept] = '\0';
	Format(name, maxlen, "%s...%s", name, tail);
}

/** Bytes of names of these sizes, each at most `cap`. */
stock int Titan_HintNames(const int[] sizes, int count, int cap)
{
	int bytes = 0;
	for (int i = 0; i < count; i++)
	{
		bytes += sizes[i] < cap ? sizes[i] : cap;
	}
	return bytes;
}

/**
 * Writes the next hint: as many lines from the start of the list as fit in
 * TITAN_LIMIT_HINT, which leave the list. Returns how many, 0 for an empty list.
 */
stock int Titan_HintPage(ArrayList lines, char[] out, int maxlen)
{
	TitanHintLine line;
	char label[sizeof(TitanHintLine::label)];
	int sizes[TITAN_HINT_LINES];
	int count = 0;
	int fixed = 0; // bytes that stay: labels, numbers, plain lines, line breaks
	int names = 0; // bytes the names need at least
	int longest = 0;
	out[0] = '\0';
	while (count < lines.Length && count < TITAN_HINT_LINES)
	{
		lines.GetArray(count, line, sizeof(line));
		int size = strlen(line.name);
		int need = 0;
		int stays = strlen(line.tail) + (count > 0 ? 1 : 0);
		if (line.plain)
		{
			stays += size;
			size = 0;
		}
		else
		{
			need = size < TITAN_HINT_SHORT ? size : TITAN_HINT_SHORT;
			if (count == 0 || !StrEqual(line.label, label))
			{
				stays += strlen(line.label) + 2;
			}
		}
		if (count > 0 && fixed + stays + names + need > TITAN_LIMIT_HINT)
		{
			break;
		}
		strcopy(label, sizeof(label), line.label);
		sizes[count++] = size;
		fixed += stays;
		names += need;
		longest = size > longest ? size : longest;
	}
	int cap = longest;
	while (cap > 0 && Titan_HintNames(sizes, count, cap) > TITAN_LIMIT_HINT - fixed)
	{
		cap--;
	}
	for (int i = 0; i < count; i++)
	{
		lines.GetArray(i, line, sizeof(line));
		if (i > 0)
		{
			StrCat(out, maxlen, "\n");
		}
		if (line.plain)
		{
			Titan_HintCut(line.name, TITAN_LIMIT_HINT);
			StrCat(out, maxlen, line.name);
		}
		else
		{
			if (i == 0 || !StrEqual(line.label, label))
			{
				StrCat(out, maxlen, line.label);
				StrCat(out, maxlen, ": ");
			}
			Titan_HintShorten(line.name, sizeof(TitanHintLine::name), cap, Titan_HintShared(lines, line.name));
			StrCat(out, maxlen, line.name);
			StrCat(out, maxlen, line.tail);
		}
		strcopy(label, sizeof(label), line.label);
	}
	for (int i = 0; i < count; i++)
	{
		lines.Erase(0);
	}
	return count;
}

/** The lists of lines that wait for the next hint, by user id. */
stock StringMap Titan_HintWaiting()
{
	static StringMap waiting;
	if (waiting == null)
	{
		waiting = new StringMap();
	}
	return waiting;
}

/** The lines that still wait for this user id, taken out, or an empty list. The caller deletes it. */
stock ArrayList Titan_HintTake(int userId)
{
	char key[16];
	IntToString(userId, key, sizeof(key));
	ArrayList lines;
	if (Titan_HintWaiting().GetValue(key, lines))
	{
		Titan_HintWaiting().Remove(key);
		return lines;
	}
	return new ArrayList(sizeof(TitanHintLine));
}

/** Shows the collected lines to a player; those that do not fit show next. New hint shapes of each `label` go to the server log. */
stock void Titan_HintShow(int client, const char[] hint, const char[] label)
{
	ArrayList lines = Titan_HintTake(GetClientUserId(client));
	Titan_HintRead(hint, lines);
	Titan_HintSend(client, lines, label);
}

/** Shows the next hint of the list, keeps the rest for later and deletes the list. */
stock void Titan_HintSend(int client, ArrayList lines, const char[] label)
{
	char text[TITAN_LIMIT_HINT + 1];
	int shown = Titan_HintPage(lines, text, sizeof(text));
	if (shown > 0)
	{
		PrintHintText(client, "%s", text);
		Titan_HintProof(label, text, shown, lines.Length);
	}
	if (lines.Length > 0)
	{
		TitanHintLine line;
		for (int i = 0; i < lines.Length; i++)
		{
			lines.GetArray(i, line, sizeof(line));
			line.fresh = false;
			lines.SetArray(i, line, sizeof(line));
		}
		// A new handle each time: the timer of an older list then does nothing.
		ArrayList rest = lines.Clone();
		char key[16];
		int userId = GetClientUserId(client);
		IntToString(userId, key, sizeof(key));
		Titan_HintWaiting().SetValue(key, rest);
		DataPack pack;
		CreateDataTimer(TITAN_HINT_NEXT, Titan_HintTimer, pack);
		pack.WriteCell(userId);
		pack.WriteCell(rest);
		pack.WriteString(label);
	}
	delete lines;
}

/** The lines that did not fit, when no newer progress showed them yet. */
public Action Titan_HintTimer(Handle timer, DataPack pack)
{
	pack.Reset();
	int userId = pack.ReadCell();
	ArrayList rest = pack.ReadCell();
	char label[48], key[16];
	pack.ReadString(label, sizeof(label));
	IntToString(userId, key, sizeof(key));
	ArrayList now;
	if (!Titan_HintWaiting().GetValue(key, now) || now != rest)
	{
		return Plugin_Stop;
	}
	Titan_HintWaiting().Remove(key);
	int client = GetClientOfUserId(userId);
	if (client == 0 || !IsClientInGame(client))
	{
		delete rest;
		return Plugin_Stop;
	}
	Titan_HintSend(client, rest, label);
	return Plugin_Stop;
}

/** The first hint of each kind and number of lines since the plugin loaded goes to the server log, so a release can be checked. */
stock void Titan_HintProof(const char[] label, const char[] text, int shown, int waiting)
{
	static StringMap seen;
	if (seen == null)
	{
		seen = new StringMap();
	}
	char key[64], flat[TITAN_LIMIT_HINT * 2];
	FormatEx(key, sizeof(key), "%s/%d/%d", label, shown, waiting > 0);
	if (seen.SetValue(key, 1, false))
	{
		strcopy(flat, sizeof(flat), text);
		ReplaceString(flat, sizeof(flat), "\n", " | ");
		LogMessage("First %s hint with %d line(s), %d more next, %d bytes: %s", label, shown, waiting, strlen(text), flat);
	}
}
