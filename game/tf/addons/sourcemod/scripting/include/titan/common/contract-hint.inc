// The progress hint of a contract (titantf/titan#1558): one line that names
// the kind of contract first, so a player with several knows which one moved.
//   Daily Contract: Get 10 kills +1 [3/10]
//   Campaign Contract: Boss Hunter from Machine Attacks campaign +1 [3/10]
// The game cuts a hint at 253 bytes. The numbers are the point of the line, so
// the lines carry the marks of titan/common/fit (#1679): Titan_HintAdd collects
// the lines of all contracts, and Titan_HintShow shortens the long names first,
// then the campaigns, so each contract keeps its numbers.
#if defined _titan_common_contract_hint_included
 #endinput
#endif
#define _titan_common_contract_hint_included

#include <titan/common/fit>

/** Bytes one line shows at most, so it is not wider than the screen. */
#define TITAN_HINT_LINE 125
/** Room for the lines of one hint before they are shortened, with their marks. */
#define TITAN_HINT_ROOM 768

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

/** True when `text` ends in the word "campaign", so the hint does not say it twice. */
stock bool Titan_HintIsCampaign(const char[] text)
{
	int at = strlen(text) - 8;
	return at >= 0 && (at == 0 || text[at - 1] == ' ') && StrEqual(text[at], "campaign", false);
}

/**
 * "<label>: <name> from <campaign> campaign<tail>", at most TITAN_HINT_LINE
 * bytes on screen. `campaign` may be empty. The label and the tail are never
 * cut. The line has marks: show it with Titan_HintShow.
 */
stock void Titan_ContractText(char[] out, int maxlen, const char[] label, const char[] name, const char[] campaign, const char[] tail)
{
	char title[192];
	char from[128];
	char last[12];
	strcopy(title, sizeof(title), name);
	strcopy(from, sizeof(from), campaign);
	int room = TITAN_HINT_LINE - strlen(label) - 2 - strlen(tail);
	int words = 0;
	if (from[0] != '\0')
	{
		if (!Titan_HintIsCampaign(from))
		{
			strcopy(last, sizeof(last), " campaign");
		}
		words = 6 + strlen(last); // " from " and " campaign"
		int left = room - words - strlen(from);
		// The name gives way first, down to half of the room; then the campaign.
		Titan_HintCut(title, left > room / 2 ? left : room / 2);
		Titan_HintCut(from, room - words - strlen(title));
	}
	else
	{
		Titan_HintCut(title, room);
	}
	if (from[0] != '\0')
	{
		char origin[160];
		FormatEx(origin, sizeof(origin), " from %s%s", from, last);
		FormatEx(out, maxlen, "%s: " ... FIT_NAME ... FIT_DETAIL ... "%s", label, title, origin, tail);
	}
	else
	{
		FormatEx(out, maxlen, "%s: " ... FIT_NAME ... "%s", label, title, tail);
	}
}

/** One progress line: "<label>: <name> from <campaign> campaign +<added> [<have>/<goal>]". */
stock void Titan_ContractLine(char[] out, int maxlen, const char[] label, const char[] name, const char[] campaign,
	const char[] added, const char[] have, const char[] goal)
{
	char tail[64];
	FormatEx(tail, sizeof(tail), " +%s [%s/%s]", added, have, goal);
	Titan_ContractText(out, maxlen, label, name, campaign, tail);
}

/** Adds one whole line to a hint of TITAN_HINT_ROOM. False, and nothing added, when there is no room. */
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

/** Shortens the lines of a hint until all of them fit; with too many contracts the last whole lines go. */
stock void Titan_HintFit(char[] hint, int maxlen)
{
	if (!Titan_FitText(hint, maxlen, TITAN_LIMIT_HINT, "contract hint"))
	{
		int end = FindCharInString(hint, '\n', true);
		if (end > 0)
		{
			hint[end] = '\0';
		}
	}
}

/** Shows the collected lines to a player. The first hint of each `label` goes to the server log. */
stock void Titan_HintShow(int client, char[] hint, int maxlen, const char[] label)
{
	Titan_HintFit(hint, maxlen);
	PrintHintText(client, "%s", hint);
	Titan_HintProof(label, hint);
}

/** The first hint of each kind since the plugin loaded goes to the server log, so a release can be checked. */
stock void Titan_HintProof(const char[] label, const char[] line)
{
	static StringMap seen;
	if (seen == null)
	{
		seen = new StringMap();
	}
	if (seen.SetValue(label, 1, false))
	{
		LogMessage("First %s hint: %s", label, line);
	}
}
