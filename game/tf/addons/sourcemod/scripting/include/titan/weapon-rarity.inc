// How good a custom weapon is, as a rarity (titantf/titan#1656): one score of its
// own stats next to the normal weapon, its colour in chat, on the ground and on
// titan.tf, and its name in that colour. titan-robotweapons and titan-legends
// share it. The site has the same table for weapons from before it
// (apps/server/src/services/inventory/weapon-rarity.ts); its test compares the
// two. No game state here; tests in tests/test-titan-weapon-rarity.sp.
#if defined _titan_weapon_rarity_included
 #endinput
#endif
#define _titan_weapon_rarity_included

#include <titan/found-weapon-rules>

/** The site's rarities, worst to best (ITEM_RARITY_ORDER). A Base weapon goes up to Legendary. */
enum TitanWeaponRarity
{
	TitanWeaponRarity_Common = 0,
	TitanWeaponRarity_Uncommon,
	TitanWeaponRarity_Rare,
	TitanWeaponRarity_Epic,
	TitanWeaponRarity_Legendary,
	TitanWeaponRarity_Mythic,
	TitanWeaponRarity_Exotic
};
#define TITAN_WEAPON_RARITIES 7

/** The score a weapon needs for each rarity; less is Common. */
#define TITAN_SCORE_UNCOMMON  3.0
#define TITAN_SCORE_RARE      8.0
#define TITAN_SCORE_EPIC      15.0
#define TITAN_SCORE_LEGENDARY 30.0

/** How a stat counts. UP: times better when higher, 1.0 is normal. DOWN: when lower. ADD: 0 is normal. ON: it has it or not. */
#define TITAN_SCORE_UP   0
#define TITAN_SCORE_DOWN 1
#define TITAN_SCORE_ADD  2
#define TITAN_SCORE_ON   3
/** Twice as good adds a stat's weight once, eight times as good three times, and no stat adds more. */
#define TITAN_SCORE_STEPS 3.0

/** How good these stats are next to the normal weapon: 0.0 is as good, below is worse. */
stock float TitanRarity_Score(const int[] attrs, const float[] values, int count)
{
	// Attribute, how it counts, its weight in tenths. What is not here (looks, sounds, a slower robot) counts nothing.
	static const int stats[][] = {
		// damage, time between shots, more bullets
		{ 1, TITAN_SCORE_UP, 100 }, { 2, TITAN_SCORE_UP, 100 }, { 476, TITAN_SCORE_UP, 100 }, { 5, TITAN_SCORE_DOWN, 100 },
		{ 6, TITAN_SCORE_DOWN, 100 }, { 394, TITAN_SCORE_DOWN, 100 }, { 396, TITAN_SCORE_DOWN, 100 }, { 45, TITAN_SCORE_UP, 100 },
		// clip and reload
		{ 3, TITAN_SCORE_UP, 50 }, { 4, TITAN_SCORE_UP, 50 }, { 335, TITAN_SCORE_UP, 50 }, { 424, TITAN_SCORE_UP, 50 },
		{ 440, TITAN_SCORE_ADD, 40 }, { 96, TITAN_SCORE_DOWN, 50 }, { 97, TITAN_SCORE_DOWN, 50 }, { 318, TITAN_SCORE_DOWN, 50 },
		// blast, projectiles, spread
		{ 99, TITAN_SCORE_UP, 40 }, { 100, TITAN_SCORE_UP, 40 }, { 103, TITAN_SCORE_UP, 20 }, { 104, TITAN_SCORE_UP, 20 },
		{ 101, TITAN_SCORE_UP, 20 }, { 102, TITAN_SCORE_UP, 20 }, { 36, TITAN_SCORE_DOWN, 20 }, { 106, TITAN_SCORE_DOWN, 20 },
		{ 411, TITAN_SCORE_ADD, -10 },
		// healing, ammo, banner and bow charge
		{ 7, TITAN_SCORE_UP, 50 }, { 8, TITAN_SCORE_UP, 50 }, { 9, TITAN_SCORE_UP, 40 }, { 10, TITAN_SCORE_UP, 40 },
		{ 314, TITAN_SCORE_ADD, 10 }, { 37, TITAN_SCORE_UP, 15 }, { 76, TITAN_SCORE_UP, 15 }, { 77, TITAN_SCORE_UP, 15 },
		{ 78, TITAN_SCORE_UP, 15 }, { 79, TITAN_SCORE_UP, 15 }, { 278, TITAN_SCORE_DOWN, 40 }, { 41, TITAN_SCORE_UP, 40 },
		// fire, melee reach, minigun spin-up
		{ 71, TITAN_SCORE_UP, 20 }, { 72, TITAN_SCORE_UP, 20 }, { 73, TITAN_SCORE_UP, 10 }, { 74, TITAN_SCORE_UP, 10 },
		{ 264, TITAN_SCORE_UP, 20 }, { 86, TITAN_SCORE_DOWN, 10 }, { 87, TITAN_SCORE_DOWN, 10 },
		// health on a hit or a kill
		{ 16, TITAN_SCORE_ADD, 10 }, { 110, TITAN_SCORE_ADD, 10 }, { 741, TITAN_SCORE_ADD, 10 }, { 180, TITAN_SCORE_ADD, 5 },
		{ 220, TITAN_SCORE_ON, 20 },
		// special effects
		{ 31, TITAN_SCORE_ADD, 20 }, { 149, TITAN_SCORE_ADD, 20 }, { 182, TITAN_SCORE_ADD, 10 }, { 32, TITAN_SCORE_ON, 20 },
		{ 208, TITAN_SCORE_ON, 30 }, { 218, TITAN_SCORE_ON, 30 }, { 266, TITAN_SCORE_ON, 30 }, { 389, TITAN_SCORE_ON, 30 },
		{ 397, TITAN_SCORE_ADD, 20 }, { 323, TITAN_SCORE_ADD, 20 }, { 488, TITAN_SCORE_ADD, 20 }, { 362, TITAN_SCORE_ON, 30 },
		{ 408, TITAN_SCORE_ON, 30 },
		// drawbacks
		{ 204, TITAN_SCORE_ON, -30 }, { 138, TITAN_SCORE_UP, 10 }, { 356, TITAN_SCORE_ON, -20 }, { 869, TITAN_SCORE_ON, -30 }
	};
	float score = 0.0;
	for (int i = 0; i < count; i++)
	{
		for (int s = 0; s < sizeof(stats); s++)
		{
			if (stats[s][0] == attrs[i])
			{
				score += float(stats[s][2]) / 10.0 * TitanRarity_Steps(stats[s][1], values[i]);
				break;
			}
		}
	}
	return score;
}

/** How many times one stat's weight counts, -TITAN_SCORE_STEPS to TITAN_SCORE_STEPS. */
stock float TitanRarity_Steps(int kind, float value)
{
	float steps;
	switch (kind)
	{
		case TITAN_SCORE_ON: return value > 0.0 ? 1.0 : 0.0;
		case TITAN_SCORE_ADD: steps = Logarithm(1.0 + (value > 0.0 ? value : 0.0), 2.0);
		case TITAN_SCORE_UP: steps = value > 0.0 ? Logarithm(value, 2.0) : -TITAN_SCORE_STEPS;
		case TITAN_SCORE_DOWN: steps = value > 0.0 ? -Logarithm(value, 2.0) : TITAN_SCORE_STEPS;
	}
	if (steps > TITAN_SCORE_STEPS)
	{
		return TITAN_SCORE_STEPS;
	}
	return steps < -TITAN_SCORE_STEPS ? -TITAN_SCORE_STEPS : steps;
}

/** The rarity a score gives a Base weapon. */
stock TitanWeaponRarity TitanRarity_OfScore(float score)
{
	if (score >= TITAN_SCORE_LEGENDARY)
	{
		return TitanWeaponRarity_Legendary;
	}
	if (score >= TITAN_SCORE_EPIC)
	{
		return TitanWeaponRarity_Epic;
	}
	if (score >= TITAN_SCORE_RARE)
	{
		return TitanWeaponRarity_Rare;
	}
	return score >= TITAN_SCORE_UNCOMMON ? TitanWeaponRarity_Uncommon : TitanWeaponRarity_Common;
}

/** The rarity of a weapon: its tier's, or by its stats for a Base one. A Legend's weapon (`legend`) is never below Legendary. */
stock TitanWeaponRarity TitanRarity_OfWeapon(TitanWeaponTier tier, bool legend, const int[] attrs, const float[] values, int count)
{
	switch (tier)
	{
		case TitanWeaponTier_Mythic: return TitanWeaponRarity_Mythic;
		case TitanWeaponTier_Exotic: return TitanWeaponRarity_Exotic;
	}
	return legend ? TitanWeaponRarity_Legendary : TitanRarity_OfScore(TitanRarity_Score(attrs, values, count));
}

/** The rarity as the site names it. */
stock void TitanRarity_Name(TitanWeaponRarity rarity, char[] name, int maxlen)
{
	static const char names[][] = { "Common", "Uncommon", "Rare", "Epic", "Legendary", "Mythic", "Exotic" };
	strcopy(name, maxlen, names[view_as<int>(rarity)]);
}

/** The rarity the site names. False for one a weapon never has: `rarity` stays as it is. */
stock bool TitanRarity_OfName(const char[] name, TitanWeaponRarity &rarity)
{
	char known[16];
	for (int i = 0; i < TITAN_WEAPON_RARITIES; i++)
	{
		TitanRarity_Name(view_as<TitanWeaponRarity>(i), known, sizeof(known));
		if (StrEqual(name, known))
		{
			rarity = view_as<TitanWeaponRarity>(i);
			return true;
		}
	}
	return false;
}

/** The site's colour of the rarity (0xRRGGBB). */
stock int TitanRarity_Color(TitanWeaponRarity rarity)
{
	static const int colors[] = { 0x7E7E7E, 0x00AA4C, 0x008EC1, 0xAC00E6, 0xDB9E1C, 0xFFD700, 0x921B54 };
	return colors[view_as<int>(rarity)];
}

/** That colour as an outline takes it (tf_glow, "r g b a"). */
stock void TitanRarity_Glow(TitanWeaponRarity rarity, char[] color, int maxlen)
{
	int rgb = TitanRarity_Color(rarity);
	Format(color, maxlen, "%d %d %d 255", (rgb >> 16) & 0xFF, (rgb >> 8) & 0xFF, rgb & 0xFF);
}

/** The weapon's name for a chat line, in the colour of its rarity; the text after it has the normal colour. */
stock void TitanRarity_Paint(TitanWeaponRarity rarity, const char[] title, char[] painted, int maxlen)
{
	Format(painted, maxlen, "\x07%06X%s\x01", TitanRarity_Color(rarity), title);
}
/** Room for a painted name: the longest title, its colour and the colour after it. */
#define TITAN_PAINTED_BYTES 112

/**
 * The name of any item for a chat line (#1854), in the colour of the rarity the site sent with it. One
 * without a rarity, or with one that is not in the table here, has the line's own colour (`fallback`).
 */
stock void TitanRarity_PaintNamed(const char[] quality, const char[] title, const char[] fallback, char[] painted, int maxlen)
{
	TitanWeaponRarity rarity;
	if (TitanRarity_OfName(quality, rarity))
	{
		TitanRarity_Paint(rarity, title, painted, maxlen);
		return;
	}
	Format(painted, maxlen, "%s%s\x01", fallback, title);
}

/**
 * Colours the first `title` in a finished line, from byte `from`; the text after it goes on in `after`.
 * Returns where to look for the next item. The line stays as it is when the title is not in it, the
 * rarity is not known or the colours do not fit in `maxlen`.
 */
stock int TitanRarity_PaintIn(char[] text, int maxlen, int from, const char[] quality, const char[] title, const char[] after)
{
	TitanWeaponRarity rarity;
	int at = title[0] != '\0' ? StrContains(text[from], title) : -1;
	if (at == -1 || !TitanRarity_OfName(quality, rarity) || strlen(text) + 7 + strlen(after) >= maxlen)
	{
		return from;
	}
	char painted[TITAN_PAINTED_BYTES];
	Format(painted, sizeof(painted), "\x07%06X%s%s", TitanRarity_Color(rarity), title, after);
	ReplaceStringEx(text[from], maxlen - from, title, painted);
	return from + at + strlen(painted);
}
