// titan-cosmetics: which TF2 medal stands for each level tier (#204).
// Item definition indexes of TF2's own items_game.txt. Every one is a
// tf_wearable in the equip region "medal" that all nine classes can wear; the
// game picks the model of the class and the skin from the definition itself.
// The numeral counts first, then the grade: every numeral is one family of
// medals, so a medal of a higher numeral never looks like one of a lower.
// scripts/game/worn-medal.test.ts checks that no medal is used twice.

// medal:career-<grade>-<numeral>: one row for each numeral, Civilian to Elite.
int g_iCareerMedal[48] =
{
	// I, pins: Polycount, Faerie Solitaire, SpaceChem, Portal 2, Vigilant, TTG
	262, 956, 432, 299, 855, 296,
	// II, badges: Awesomenauts, Triple A, Electric Badge-aloo, Whale Bone Charm, Hitt Mann, Baronial
	818, 865, 30000, 873, 943, 1096,
	// III, crests: Atomic Accolade, Heroic Companion, Mark of the Saint, Croft's, Bolgan Family, Merc Medal
	767, 868, 586, 1024, 704, 718,
	// IV, winter: Smissmas Wreath, Special Snowflake 2015 and 2016, Spectral Snowflake, Gift of Giving 2015 and 2016
	992, 9047, 9307, 9732, 9048, 9308,
	// V, Tip of the Hats 2016 and 2017, three steps each
	9231, 9232, 9233, 9632, 9631, 9630,
	// VI, Blapature Co. 2018 and Tip of the Hats 2018, three steps each
	10011, 10012, 10013, 10266, 10265, 10264,
	// VII, charity: ESA Rewind II (three steps), Philanthropist's Indulgence, Heartfelt Hug, Heartfelt Hero
	9857, 9858, 9859, 9731, 9515, 9941,
	// VIII, Mann vs. Machine: Canteen Crasher Rust and Iron, Carbon Compassion, Tour of Duty Intermediate 1, Advanced 1 and 2
	9912, 9911, 13215, 870, 726, 975,
};

// medal:prestige-<metal>-<stars>: one row for each metal, 1 to 5 stars.
int g_iPrestigeMedal[25] =
{
	// Bronze: Employee Badge C, Copper Crest, Duel Medal, Canteen Crasher, Bruised Johnstone
	166, 592, 242, 9910, 13337,
	// Silver: Employee Badge B, Silver Crest, Duel Medal, Canteen Crasher, Zebra Zirconia
	165, 636, 243, 9909, 13216,
	// Gold: Employee Badge A, Dr. Grordbort's Crest, Duel Medal, Canteen Crasher, Lahsuniya Ratna
	164, 443, 244, 9908, 13217,
	// Platinum: Employee Badge Plat, Tour of Duty Advanced 3, Duel Medal, Canteen Crasher, Alluring Artifact
	170, 1066, 245, 9907, 13339,
	// Diamond: End of the Line, Invasion, Generous Gemstone, Tour of Duty Expert 1, Vitality
	30559, 30670, 14493, 871, 13382,
};
