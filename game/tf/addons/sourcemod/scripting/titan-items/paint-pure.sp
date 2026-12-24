// titan-items: the Paint Can rules without game state (paint.sp, #1357), so
// tests/test-titan-items-paint.sp can run them. The item types and keys are
// @hype/contracts/item-paint's: a Paint Can's `function` is its paint key,
// "custom" for the Custom Paint Can (any colour or gradient, picked on the site).

#define PAINT_CAN_TYPE    "Paint Can"
#define PAINT_CUSTOM_KEY  "custom"
#define PAINT_TITLE_TYPE  "Player Title"
#define PAINT_TRAIL_TYPE  "Trail" // tinted by titan-effects/paint.sp (#309)
#define PAINT_BACKBLING_TYPE "Backbling"
#define TITLE_RESIZER_TYPE "Title Resizer" // @hype/contracts/title-size (#1676): used like a Paint Can, always on the site
#define NAMING_TAG_TYPE    "Naming Tag" // @hype/contracts/item-tags (#1358): the text is written on the site
#define DESCRIPTION_TAG_TYPE "Description Tag"
#define STRANGIFIER_TYPE   "Strangifier" // @hype/contracts/strange-tools (#1358): the items are picked on the site
#define STRANGE_TRANSFER_TYPE "Strange Count Transfer Tool"
#define REPAIR_KIT_TYPE    "Weapon Repair Kit" // @hype/contracts/weapon-kits (#1658, #1844): the weapon is picked on the site
#define REINFORCEMENT_KIT_TYPE "Weapon Reinforcement Kit"

/** Is this a Naming Tag or a Description Tag (#1358)? Not the "Name Tag", which is worn in chat. */
stock bool Paint_IsItemTag(const char[] type)
{
	return StrEqual(type, NAMING_TAG_TYPE) || StrEqual(type, DESCRIPTION_TAG_TYPE);
}

/** Is this a Strangifier or a Strange Count Transfer Tool (#1358)? */
stock bool Paint_IsStrangeTool(const char[] type)
{
	return StrEqual(type, STRANGIFIER_TYPE) || StrEqual(type, STRANGE_TRANSFER_TYPE);
}

/** Is this a Weapon Repair Kit (#1658) or a Weapon Reinforcement Kit (#1844)? */
stock bool Paint_IsWeaponKit(const char[] type)
{
	return StrEqual(type, REPAIR_KIT_TYPE) || StrEqual(type, REINFORCEMENT_KIT_TYPE);
}

/** Is an item of this type a tool the player uses on one of their items: a Paint Can, a Title Resizer (#1676), a tag, a Strange tool (#1358) or a weapon kit (#1658)? */
stock bool Paint_IsTool(const char[] type)
{
	return StrEqual(type, PAINT_CAN_TYPE) || StrEqual(type, TITLE_RESIZER_TYPE)
		|| Paint_IsItemTag(type) || Paint_IsStrangeTool(type) || Paint_IsWeaponKit(type);
}

/** Is this the Custom Paint Can's key (its `function`)? */
stock bool Paint_IsCustom(const char[] fn)
{
	char key[32];
	strcopy(key, sizeof(key), fn);
	TrimString(key);
	return StrEqual(key, PAINT_CUSTOM_KEY, false);
}

/** Does a paint tint the picture or model of this type (contract TINTED_TYPES)? */
stock bool Paint_IsTinted(const char[] type)
{
	return StrEqual(type, PAINT_TRAIL_TYPE) || StrEqual(type, PAINT_BACKBLING_TYPE);
}

/**
 * Can a Paint Can be used on an item of this type? Name tags, player
 * titles, trails and backblings (contract PAINTABLE_TYPES), never a Passive
 * Name Tag or a Building Title.
 */
stock bool Paint_IsTarget(const char[] type)
{
	if (StrEqual(type, PAINT_TITLE_TYPE) || Paint_IsTinted(type))
	{
		return true;
	}
	return StrContains(type, "Name Tag") != -1 && StrContains(type, "Passive") == -1;
}

/** The menu row of a paintable item: "Title: <name>", "Trail: <name>", "Backbling: <name>" or "Name Tag: <name>" (its own prefix taken off). */
stock void Paint_TargetLabel(const char[] type, const char[] name, char[] out, int maxlen)
{
	char words[128];
	strcopy(words, sizeof(words), name);
	ReplaceString(words, sizeof(words), "Limited Name Tag: ", "");
	ReplaceString(words, sizeof(words), "Name Tag: ", "");
	ReplaceString(words, sizeof(words), "*", "");
	ReplaceString(words, sizeof(words), "Trail: ", "");
	ReplaceString(words, sizeof(words), "Backbling: ", "");
	TrimString(words);
	if (Paint_IsTinted(type))
	{
		Format(out, maxlen, "%s: %s", type, words);
		return;
	}
	Format(out, maxlen, "%s: %s", StrEqual(type, PAINT_TITLE_TYPE) ? "Title" : "Name Tag", words);
}

/**
 * The "Paint Color: ..." line of a can by its item name, for a server answer
 * without one (contract paintLine): the name without "Paint Can: " or
 * " Paint Can" ("Paint Can: Pink as Hell" paints "Paint Color: Pink as Hell").
 */
stock void Paint_FallbackLine(const char[] canName, char[] out, int maxlen)
{
	char paint[128];
	strcopy(paint, sizeof(paint), canName);
	ReplaceString(paint, sizeof(paint), "Paint Can: ", "");
	ReplaceString(paint, sizeof(paint), " Paint Can", "");
	TrimString(paint);
	Format(out, maxlen, "Paint Color: %s", paint);
}
