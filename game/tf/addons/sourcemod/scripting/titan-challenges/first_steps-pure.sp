// titan-challenges: the side panel block of a new player's First steps (#2089).
// Pure: no players, no titan-api (tests/test-titan-first-steps.sp).

#define FIRST_WIDTH 32
/** The block fits one page of the side panel (KeyHintText shows 255 bytes). */
#define FIRST_BLOCK_BYTES 252
/** A longer task or reward would push the rest off the page. */
#define FIRST_TASK_BYTES 110
#define FIRST_PAYS_BYTES 80
// The empty line between two parts, like PANEL_GAP: a line of one space ends a block.
#define FIRST_GAP "  \n"

/**
 * "First steps 1 of 4", the task with its count, when it opens and what it
 * pays, with an empty line between the parts. `count`, `opens` and `pays`: empty for none.
 */
void First_Build(char[] out, int maxlen, const char[] name, int step, int steps, const char[] task, const char[] count, const char[] opens, const char[] pays)
{
	char what[FIRST_TASK_BYTES + 60], line[FIRST_TASK_BYTES + 60];
	FormatEx(line, sizeof(line), "%s%s%s", task, count[0] == '\0' ? "" : " ", count);
	Titan_WrapText(line, what, sizeof(what), FIRST_WIDTH);
	FormatEx(out, maxlen, "%s %d of %d\n" ... FIRST_GAP ... "%s\n", name, step, steps, what);
	if (opens[0] != '\0')
	{
		Format(out, maxlen, "%sOpens in %s\n", out, opens);
	}
	if (pays[0] != '\0')
	{
		FormatEx(line, sizeof(line), "Pays %s", pays);
		Titan_WrapText(line, what, sizeof(what), FIRST_WIDTH);
		Format(out, maxlen, "%s" ... FIRST_GAP ... "%s\n", out, what);
	}
	StrCat(out, maxlen, " \n");
}

/** The words of one part, or `fallback` when they are too long or missing. */
void First_Words(char[] text, int maxlen, int bytes, const char[] fallback)
{
	if (text[0] == '\0' || strlen(text) > bytes)
	{
		strcopy(text, maxlen, fallback);
	}
}
