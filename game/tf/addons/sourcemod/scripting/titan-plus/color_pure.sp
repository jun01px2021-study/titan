// titan-plus: how every colour command and the !plus menu read a typed colour (titantf/titan#1915).
// No game calls here, so tests/test-titan-plus.sp can include it.

/**
 * Reads what a player typed as a colour. `hex` gets 6 digits, or "" for "reset" (the default colour). With
 * `alpha` 8 digits (RRGGBBAA) are a colour too. A "#" in front is skipped. False when it is no colour.
 */
bool Color_Read(const char[] typed, char[] hex, int maxlen, bool alpha)
{
	hex[0] = '\0';
	if (StrEqual(typed, "reset", false))
	{
		return true;
	}
	int from = typed[0] == '#' ? 1 : 0;
	int digits = strlen(typed) - from;
	if (digits != 6 && (digits != 8 || !alpha))
	{
		return false;
	}
	for (int i = from; typed[i] != '\0'; i++)
	{
		int c = CharToLower(typed[i]);
		if (!((c >= '0' && c <= '9') || (c >= 'a' && c <= 'f')))
		{
			return false;
		}
	}
	strcopy(hex, maxlen, typed[from]);
	return true;
}
