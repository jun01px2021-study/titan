// titan-players: the quote of the day under the title of the !today menu (#195).
// The API picks one TF2 quote per UTC day for all servers and returns it as
// `quote {speaker, text}` in GET /players/:id/today; null (or absent on older
// APIs) shows nothing.

#include <titan/menu>
#include <titan/common/wrap>

// DAILY_QUOTE_LIMITS in packages/contracts/src/daily-quotes.ts, plus the NUL.
#define TODAY_QUOTE_TEXT 65
#define TODAY_QUOTE_SPEAKER 25

/** Appends the quote and who says it, after an empty line. */
void Today_QuoteLine(JSONObject feed, char[] text, int maxlen)
{
	if (feed == null || !feed.HasKey("quote") || feed.IsNull("quote"))
	{
		return;
	}
	JSONObject quote = view_as<JSONObject>(feed.Get("quote"));
	if (quote == null)
	{
		return;
	}
	char words[TODAY_QUOTE_TEXT], speaker[TODAY_QUOTE_SPEAKER];
	bool complete = quote.GetString("text", words, sizeof(words)) && quote.GetString("speaker", speaker, sizeof(speaker));
	delete quote;
	if (!complete)
	{
		return;
	}
	TitanAPI_SanitizeRemoteText(words, sizeof(words));
	TitanAPI_SanitizeRemoteText(speaker, sizeof(speaker));
	if (words[0] == '\0' || speaker[0] == '\0')
	{
		return;
	}
	char shown[TODAY_QUOTE_TEXT + 8]; // the quote marks and the line breaks
	Format(shown, sizeof(shown), "\"%s\"", words);
	Titan_WrapText(shown, shown, sizeof(shown), TITAN_MENU_WIDTH);
	// A space on the empty line: TF2 menus drop lines without a character.
	Format(text, maxlen, "%s\n \n%s\n- %s", text, shown, speaker);
}
