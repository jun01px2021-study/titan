// titan-chat: the two name tags around a player's name. Loadout slot `nametag`
// (3) prints before the name, `nametagpost` (60) after it: the slot decides the
// side. Same rule as @hype/contracts/name-tags (`tagFromItem`, `fitName`): a
// tag is shown whole or not at all, and the name is never cut for a tag. The
// size rules are in nametags-pure.sp, the scoreboard in nametags-board.sp.
//
// A tag with a gradient (#1343: the slot's `gradient` spec, or a `function`
// that is one; #1357: a Paint Can's gradient, which the server puts there in
// place of the tag's colour) prints its words a colour per run of letters
// along the gradient, from the same spec the overhead title animates
// (include/titan/common/shimmer.inc). A solid paint is the slot's `function`.

#include "nametags-board.sp"

/** The first "#RRGGBB" code in an item name (without "#"), or "". */
static void NameTags_InlineHex(const char[] name, char[] out, int maxlen)
{
	out[0] = '\0';
	int len = strlen(name);
	char code[8];
	for (int i = 0; i + 6 < len; i++)
	{
		if (name[i] != '#')
		{
			continue;
		}
		strcopy(code, 7, name[i + 1]);
		if (Titan_IsValidHex(code))
		{
			strcopy(out, maxlen, code);
			return;
		}
	}
}

/**
 * The gradient spec of the tag in loadout slot `key` (#1357) into `out`, made
 * valid (Titan_ParseGradient), "" for a one-colour tag: the slot's `gradient`,
 * else its `function` when that is a spec. False for a one-colour tag.
 */
static bool NameTags_ReadGradient(int client, const char[] key, const char[] fn, char[] out, int maxlen)
{
	out[0] = '\0';
	char path[64], spec[NAME_TAG_GRADIENT_MAX];
	Format(path, sizeof(path), "loadout.slots.%s.gradient", key);
	if (!TitanAPI_GetString(client, path, spec, sizeof(spec)) || spec[0] == '\0')
	{
		strcopy(spec, sizeof(spec), fn);
	}
	TrimString(spec);
	int stops[TITAN_GRADIENT_STOPS_MAX], count;
	float period;
	if (Titan_ParseGradient(spec, stops, count, period) == TITAN_GRADIENT_NONE)
	{
		return false;
	}
	strcopy(out, maxlen, spec);
	return true;
}

/**
 * The words, colour and item ref of the tag in loadout slot `key`. The words
 * are the item name without "Limited Name Tag: ", "Name Tag: " and "*", with
 * its "#RRGGBB" codes as colour switches (NameTags_ColorCodes); the colour is
 * the item's `function`, else the first colour code of its name, else "".
 * `plain` gets the words without the codes (#1139), `gradient` the tag's
 * gradient spec ("" for one colour, NameTags_ReadGradient). False when the
 * slot shows no tag.
 */
static bool NameTags_Read(int client, const char[] key, char[] text, int textLen, char[] plain, int plainLen, char[] color, int colorLen,
	char[] gradient, int gradientLen, char[] ref, int refLen)
{
	text[0] = '\0';
	plain[0] = '\0';
	color[0] = '\0';
	gradient[0] = '\0';
	ref[0] = '\0';
	char path[64], tag[NAME_TAG_MAX], words[NAME_TAG_MAX], raw[NAME_TAG_GRADIENT_MAX], fn[NAME_TAG_GRADIENT_MAX];
	Format(path, sizeof(path), "loadout.slots.%s.name", key);
	if (!TitanAPI_GetString(client, path, tag, sizeof(tag)) || tag[0] == '\0' || StrEqual(tag, "None"))
	{
		return false;
	}
	Format(path, sizeof(path), "loadout.slots.%s.function", key);
	if (!TitanAPI_GetString(client, path, raw, sizeof(raw)))
	{
		raw[0] = '\0';
	}
	TrimString(raw);
	if (raw[0] == '#')
	{
		strcopy(fn, sizeof(fn), raw[1]);
	}
	else
	{
		strcopy(fn, sizeof(fn), raw);
	}
	if (strlen(fn) != 6 || !Titan_IsValidHex(fn))
	{
		NameTags_InlineHex(tag, fn, sizeof(fn));
	}
	ReplaceString(tag, sizeof(tag), "Limited Name Tag: ", "");
	ReplaceString(tag, sizeof(tag), "Name Tag: ", "");
	ReplaceString(tag, sizeof(tag), "*", "");
	ReplaceString(tag, sizeof(tag), "''", "'");
	Chat_StripColorBytes(tag);
	strcopy(words, sizeof(words), tag);
	NameTags_StripCodes(words);
	TrimString(words);
	NameTags_ColorCodes(tag);
	TrimString(tag);
	if (tag[0] == '\0' || words[0] == '\0')
	{
		return false;
	}
	strcopy(text, textLen, tag);
	strcopy(plain, plainLen, words);
	if (NameTags_ReadGradient(client, key, raw, gradient, gradientLen))
	{
		// The colour of a gradient tag is its first stop (the spec's third word).
		char parts[3][16];
		ExplodeString(gradient, " ", parts, sizeof(parts), sizeof(parts[]));
		strcopy(fn, sizeof(fn), parts[2]);
	}
	if (strlen(fn) != 6 || !Titan_IsValidHex(fn))
	{
		fn[0] = '\0';
	}
	strcopy(color, colorLen, fn);
	Format(path, sizeof(path), "loadout.slots.%s.itemRef", key);
	TitanAPI_GetString(client, path, ref, refLen);
	return true;
}

/** Both tags of the player's current preset into the cache entry `c`. */
void NameTags_Load(int client, ChatCache c)
{
	char frontRef[48], backRef[48];
	NameTags_Read(client, "nametag", c.frontTag, sizeof(c.frontTag), c.frontTagPlain, sizeof(c.frontTagPlain), c.frontTagColor,
		sizeof(c.frontTagColor), c.frontTagGradient, sizeof(c.frontTagGradient), frontRef, sizeof(frontRef));
	NameTags_Read(client, "nametagpost", c.backTag, sizeof(c.backTag), c.backTagPlain, sizeof(c.backTagPlain), c.backTagColor,
		sizeof(c.backTagColor), c.backTagGradient, sizeof(c.backTagGradient), backRef, sizeof(backRef));
	// One item is never shown on both sides. The server never equips it twice,
	// but a "random" slot may have rolled the tag the other slot holds: the
	// rolled side gives way (the site does the same, services/inventory/name-tags.ts).
	if (frontRef[0] != '\0' && StrEqual(frontRef, backRef))
	{
		bool frontRandom;
		if (TitanAPI_GetBool(client, "loadout.slots.nametag.random", frontRandom) && frontRandom)
		{
			c.frontTag[0] = '\0';
			c.frontTagPlain[0] = '\0';
			c.frontTagColor[0] = '\0';
			c.frontTagGradient[0] = '\0';
		}
		else
		{
			c.backTag[0] = '\0';
			c.backTagPlain[0] = '\0';
			c.backTagColor[0] = '\0';
			c.backTagGradient[0] = '\0';
		}
	}
}

/**
 * One tag as printed: in its gradient (NameTags_GradientCodes, `spare` bytes
 * for the switches) when it has one, else in its colour with its own colour
 * codes when `keepCodes`, else in its colour alone.
 */
static void NameTags_Text(const char[] coded, const char[] plain, const char[] color, const char[] gradient, bool keepCodes, int spare,
	char[] out, int maxlen)
{
	int stops[TITAN_GRADIENT_STOPS_MAX], count;
	float period;
	if (gradient[0] != '\0' && Titan_ParseGradient(gradient, stops, count, period) != TITAN_GRADIENT_NONE
		&& NameTags_GradientCodes(plain, stops, count, NameTags_GradientRuns(spare), out, maxlen) > 0)
	{
		return;
	}
	Format(out, maxlen, "\x07%s%s", color[0] != '\0' ? color : "FFFFFF", keepCodes ? coded : plain);
}

/**
 * The tags as Format_Name prints them: `front` is "<tag> " and `back` is
 * " <tag>" (then white again), each in the tag's colour or gradient; "" when
 * left out. A gradient tag is counted in its words for the codes rule
 * (NameTags_KeepCodes); its switches take what the room has left, halved
 * when both tags have a gradient.
 */
void NameTags_Format(int client, char[] front, int frontLen, char[] back, int backLen)
{
	front[0] = '\0';
	back[0] = '\0';
	char name[MAX_NAME_LENGTH];
	GetClientName(client, name, sizeof(name));
	int nameSize = strlen(name);
	bool showFront, showBack;
	NameTags_FitSizes(nameSize, strlen(g_Cache[client].frontTagPlain), strlen(g_Cache[client].backTagPlain), showFront, showBack);
	bool frontGradient = showFront && g_Cache[client].frontTagGradient[0] != '\0';
	bool backGradient = showBack && g_Cache[client].backTagGradient[0] != '\0';
	int frontCoded = 0, backCoded = 0;
	if (showFront)
	{
		frontCoded = strlen(frontGradient ? g_Cache[client].frontTagPlain : g_Cache[client].frontTag);
	}
	if (showBack)
	{
		backCoded = strlen(backGradient ? g_Cache[client].backTagPlain : g_Cache[client].backTag);
	}
	bool coded = NameTags_KeepCodes(nameSize, frontCoded, backCoded);
	int spare = NAME_TAG_ROOM + NAME_TAG_CODE_ROOM - nameSize;
	if (showFront)
	{
		spare -= 1 + (coded ? frontCoded : strlen(g_Cache[client].frontTagPlain));
	}
	if (showBack)
	{
		spare -= 1 + (coded ? backCoded : strlen(g_Cache[client].backTagPlain));
	}
	if (frontGradient && backGradient)
	{
		spare /= 2;
	}
	char text[NAME_TAG_MAX];
	if (showFront)
	{
		NameTags_Text(g_Cache[client].frontTag, g_Cache[client].frontTagPlain, g_Cache[client].frontTagColor,
			g_Cache[client].frontTagGradient, coded, spare, text, sizeof(text));
		Format(front, frontLen, "%s ", text);
	}
	if (showBack)
	{
		NameTags_Text(g_Cache[client].backTag, g_Cache[client].backTagPlain, g_Cache[client].backTagColor,
			g_Cache[client].backTagGradient, coded, spare, text, sizeof(text));
		Format(back, backLen, " %s%s", text, C_WHITE);
	}
}
