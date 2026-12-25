// Shared number formatting stocks (ported from titan/stock/number.sp; buffers instead of
// array returns). FROZEN for domains (§10.1.1).
#if defined _titan_common_number_included
 #endinput
#endif
#define _titan_common_number_included

/** 1234567 → "1,234,567". */
stock void Titan_FormatNumber(int value, char[] out, int maxlen, int separator = ',')
{
	char digits[16];
	IntToString(value, digits, sizeof(digits));
	Titan_FormatDigits(digits, out, maxlen, separator);
}

/** The same for a number past 32 bits, kept as text (JSONObject.GetInt64): "12345678901" → "12,345,678,901" (#2016). */
stock void Titan_FormatDigits(const char[] digits, char[] out, int maxlen, int separator = ',')
{
	int len = strlen(digits);
	int first = digits[0] == '-' ? 1 : 0;
	int pos = 0;
	for (int i = 0; i < len && pos < maxlen - 1; i++)
	{
		if (i > first && (len - i) % 3 == 0 && pos < maxlen - 2)
		{
			out[pos++] = separator;
		}
		out[pos++] = digits[i];
	}
	out[pos] = '\0';
}

/**
 * Decimal text → int, clamped to cellmin..cellmax (#816). SourceMod's StringToInt runs
 * strtoul, which on the 32-bit srcds saturates anything past 4,294,967,295 to 0xFFFFFFFF,
 * i.e. -1: a wallet past 32 bits then read as -1 cent. Out-of-range text clamps instead of wrapping.
 */
stock int Titan_StringToIntClamped(const char[] text)
{
	int i = 0;
	while (text[i] == ' ' || text[i] == '\t')
	{
		i++;
	}
	bool negative = text[i] == '-';
	if (text[i] == '-' || text[i] == '+')
	{
		i++;
	}
	while (text[i] == '0' && text[i + 1] >= '0' && text[i + 1] <= '9')
	{
		i++;
	}
	int start = i;
	while (text[i] >= '0' && text[i] <= '9')
	{
		i++;
	}
	int digits = i - start;
	if (digits == 0)
	{
		return 0;
	}
	char limit[16];
	strcopy(limit, sizeof(limit), negative ? "2147483648" : "2147483647");
	if (digits > 10 || (digits == 10 && strncmp(text[start], limit, 10) > 0))
	{
		return negative ? cellmin : cellmax;
	}
	if (digits == 10 && negative && strncmp(text[start], limit, 10) == 0)
	{
		return cellmin;
	}
	char clean[16];
	strcopy(clean, digits + 1, text[start]);
	int value = StringToInt(clean);
	return negative ? -value : value;
}

/** 1500 → "1.5K", 2000000 → "2M" (legacy BigNumbersToString). */
stock void Titan_FormatBigNumber(int value, char[] out, int maxlen, bool caps = true)
{
	if (value < 1000)
	{
		Titan_FormatNumber(value, out, maxlen);
		return;
	}
	float v = float(value);
	char suffix[2];
	if (value < 1000000)
	{
		v /= 1000.0;
		strcopy(suffix, sizeof(suffix), caps ? "K" : "k");
	}
	else if (value < 1000000000)
	{
		v /= 1000000.0;
		strcopy(suffix, sizeof(suffix), caps ? "M" : "m");
	}
	else
	{
		v /= 1000000000.0;
		strcopy(suffix, sizeof(suffix), caps ? "B" : "b");
	}
	Format(out, maxlen, "%.1f%s", v, suffix);
	ReplaceString(out, maxlen, ".0", "");
}

/** 1 → "1st", 12 → "12th", 23 → "23rd". */
stock void Titan_Ordinal(int value, char[] out, int maxlen)
{
	int mod100 = value % 100;
	if (value <= 0)
	{
		Format(out, maxlen, "%d", value);
		return;
	}
	if (mod100 >= 11 && mod100 <= 13)
	{
		Format(out, maxlen, "%dth", value);
		return;
	}
	switch (value % 10)
	{
		case 1: Format(out, maxlen, "%dst", value);
		case 2: Format(out, maxlen, "%dnd", value);
		case 3: Format(out, maxlen, "%drd", value);
		default: Format(out, maxlen, "%dth", value);
	}
}
