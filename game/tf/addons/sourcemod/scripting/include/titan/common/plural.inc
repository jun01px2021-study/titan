// The plural of an item name, for every chat line that shows one (#1463).
// Same rules as the server's packages/contracts/src/plural.ts: change both together.
#if defined _titan_common_plural_included
 #endinput
#endif
#define _titan_common_plural_included

/** True when `text` ends in one of `endings` (any case). */
stock bool Titan_EndsWithAny(const char[] text, const char[][] endings, int count)
{
	int len = strlen(text);
	for (int i = 0; i < count; i++)
	{
		int size = strlen(endings[i]);
		if (size <= len && StrEqual(text[len - size], endings[i], false))
		{
			return true;
		}
	}
	return false;
}

/** True when `text` is one of `words` (any case). */
stock bool Titan_IsAnyOf(const char[] text, const char[][] words, int count)
{
	for (int i = 0; i < count; i++)
	{
		if (StrEqual(text, words[i], false))
		{
			return true;
		}
	}
	return false;
}

/** How the word `word` becomes plural: drop `drop` letters, then add `add`. */
stock void Titan_PluralEnding(const char[] word, int &drop, char[] add, int maxlen)
{
	// Words with no plural of their own.
	static const char uncounted[][] = { "ammo", "armor", "armour", "gold", "metal", "money", "music", "series", "xp" };
	// Singular words in one "s"; every other word in one "s" is plural already.
	static const char singularS[][] = { "bonus", "bus", "cactus", "campus", "canvas", "christmas", "circus", "gas", "iris", "lens", "octopus", "status", "virus", "walrus" };
	static const char irregular[][] = { "child", "foot", "tooth", "goose", "mouse" };
	static const int irregularDrop[] = { 0, 3, 4, 4, 4 };
	static const char irregularAdd[][] = { "ren", "eet", "eeth", "eese", "ice" };
	static const char mans[][] = { "caiman", "german", "human", "ottoman", "roman", "shaman", "talisman" };
	static const char hardCh[][] = { "epoch", "iarch", "loch", "monarch", "stomach", "tech" };
	static const char doubleZ[][] = { "fez", "quiz", "whiz" };
	static const char hissing[][] = { "ss", "x", "z", "ch", "sh" };
	static const char fWords[][] = { "calf", "elf", "half", "hoof", "leaf", "loaf", "scarf", "sheaf", "shelf", "thief", "wolf" };
	static const char feWords[][] = { "knife", "life", "wife" };
	static const char oWords[][] = { "echo", "hero", "mosquito", "potato", "tomato", "tornado", "torpedo", "veto", "volcano" };

	drop = 0;
	strcopy(add, maxlen, "s");
	if (Titan_IsAnyOf(word, uncounted, sizeof(uncounted)))
	{
		add[0] = '\0';
		return;
	}
	if (Titan_IsAnyOf(word, singularS, sizeof(singularS)))
	{
		strcopy(add, maxlen, "es");
		return;
	}
	if (StrEqual(word, "person", false))
	{
		drop = 4;
		strcopy(add, maxlen, "ople");
		return;
	}
	int len = strlen(word);
	for (int i = 0; i < sizeof(irregular); i++)
	{
		int size = strlen(irregular[i]);
		if (size <= len && StrEqual(word[len - size], irregular[i], false))
		{
			drop = irregularDrop[i];
			strcopy(add, maxlen, irregularAdd[i]);
			return;
		}
	}
	if (Titan_EndsWithAny(word, mans, sizeof(mans)) || Titan_EndsWithAny(word, hardCh, sizeof(hardCh)))
	{
		return;
	}
	if (len >= 3 && StrEqual(word[len - 3], "man", false))
	{
		drop = 2;
		strcopy(add, maxlen, "en");
		return;
	}
	if (len >= 3 && StrEqual(word[len - 3], "sis", false))
	{
		drop = 2;
		strcopy(add, maxlen, "es");
		return;
	}
	if (Titan_EndsWithAny(word, doubleZ, sizeof(doubleZ)))
	{
		strcopy(add, maxlen, "zes");
		return;
	}
	if (Titan_EndsWithAny(word, hissing, sizeof(hissing)) || Titan_EndsWithAny(word, oWords, sizeof(oWords)))
	{
		strcopy(add, maxlen, "es");
		return;
	}
	int last = CharToLower(word[len - 1]);
	if (last == 's')
	{
		add[0] = '\0';
		return;
	}
	if (last == 'y' && len >= 2 && FindCharInString("aeiou", CharToLower(word[len - 2])) == -1)
	{
		drop = 1;
		strcopy(add, maxlen, "ies");
		return;
	}
	if (Titan_EndsWithAny(word, fWords, sizeof(fWords)))
	{
		drop = 1;
		strcopy(add, maxlen, "ves");
		return;
	}
	if (Titan_EndsWithAny(word, feWords, sizeof(feWords)))
	{
		drop = 2;
		strcopy(add, maxlen, "ves");
	}
}

/** Names that are a phrase or carry their own count: "The Trial", "10 Sets". */
stock bool Titan_IsPhraseName(const char[] name)
{
	if (StrContains(name, "a ", false) == 0 || StrContains(name, "an ", false) == 0 || StrContains(name, "the ", false) == 0)
	{
		return true;
	}
	int digits = 0;
	while (IsCharNumeric(name[digits]))
	{
		digits++;
	}
	return digits > 0 && name[digits] == ' ';
}

/** Where the counted noun of `name` ends: "Stack" of Chests, "Paint Can": Ember, "Legend Egg" III. */
stock int Titan_CountedLength(const char[] name)
{
	static const char tails[][] = { ": ", " (", " [", " of ", " for ", " with " };
	int end = strlen(name);
	for (int i = 0; i < sizeof(tails); i++)
	{
		int at = StrContains(name, tails[i]);
		if (at > 0 && at < end)
		{
			end = at;
		}
	}
	int space = end - 1;
	bool digits = true, roman = true;
	while (space > 0 && name[space] != ' ')
	{
		digits = digits && IsCharNumeric(name[space]);
		roman = roman && (name[space] == 'I' || name[space] == 'V' || name[space] == 'X');
		space--;
	}
	return space > 0 && space < end - 1 && (digits || roman) ? space : end;
}

/**
 * The plural of an item name: "Mystery Boxes", "Stacks of Chests", "Paint Cans: Ember".
 * Names that end in a symbol or in letters other than Latin ones stay as they are.
 */
stock void Titan_Plural(const char[] name, char[] out, int maxlen)
{
	strcopy(out, maxlen, name);
	int end = Titan_CountedLength(name);
	if (end <= 0 || end >= maxlen || Titan_IsPhraseName(name))
	{
		return;
	}
	int start = end;
	while (start > 0 && (IsCharAlpha(name[start - 1]) || name[start - 1] >= 0x80))
	{
		start--;
	}
	// "é" and the other Latin letters outside ASCII start with the byte C3.
	if (start == end || (name[end - 1] >= 0x80 && (end < 2 || name[end - 2] != 0xC3)))
	{
		return;
	}
	char word[64], add[8];
	int drop, size = end - start;
	if (size >= sizeof(word))
	{
		return;
	}
	strcopy(word, size + 1, name[start]);
	Titan_PluralEnding(word, drop, add, sizeof(add));
	// "CHESTS" and "BOXES", but "REMs": a short all-caps word is initials.
	bool caps = size >= 4 || !StrEqual(add, "s");
	for (int i = 0; caps && i < size; i++)
	{
		caps = !IsCharLower(word[i]);
	}
	for (int i = 0; caps && add[i] != '\0'; i++)
	{
		add[i] = CharToUpper(add[i]);
	}
	out[end - drop] = '\0';
	StrCat(out, maxlen, add);
	StrCat(out, maxlen, name[end]);
}
