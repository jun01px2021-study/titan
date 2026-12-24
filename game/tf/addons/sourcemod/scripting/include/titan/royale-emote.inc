// Royale Emote (titantf/titan#287): the TF2 effects a player can put around their
// emotes. titan-consumables shows the titles in its menu and hands the number to
// titan-effects, which knows the particle system; titan-hud draws it.
//
// The systems are hat effects of packages/contracts/src/unusual-hat-rows.ts, so
// titan-hud knows how high each one belongs (titan-hud/unusual_data.sp).
#if defined _titan_royale_emote_included
 #endinput
#endif
#define _titan_royale_emote_included

/** An effect is a number from 1 to ROYALE_EFFECTS, or one of these. */
#define ROYALE_NONE 0
#define ROYALE_RANDOM -1
#define ROYALE_EFFECTS 12

#define ROYALE_TITLE_LEN 32

stock bool Royale_IsEffect(int effect)
{
	return effect >= 1 && effect <= ROYALE_EFFECTS;
}

/** The name players see of effect 1 to ROYALE_EFFECTS. */
stock void Royale_Title(int effect, char[] title, int maxlen)
{
	static const char titles[ROYALE_EFFECTS][] =
	{
		"Flames", "Ghost fire", "Snow", "Falling leaves", "Rainbow", "Bubbles",
		"Fireflies", "Butterflies", "White doves", "Hearts", "Music notes", "Confetti"
	};
	strcopy(title, maxlen, titles[effect - 1]);
}

/** What TitanEffects_HeadSprite reports for it, "hat <particle system>". The same order as the titles. */
stock void Royale_Spec(int effect, char[] spec, int maxlen)
{
	static const char systems[ROYALE_EFFECTS][] =
	{
		"superrare_burning1",
		"unusual_spectral_fire_parent",
		"unusual_calmsnowfall_parent",
		"unusual_autumnbreeze_parent",
		"unusual_rainglow_parent",
		"unusual_buble_parent",
		"unusual_fireflies",
		"unusual_butterfly_parent",
		"unusual_pigeons_white_parent",
		"superrare_circling_heart",
		"unusual_sheetmusic_gold_parent",
		"superrare_confetti_purple"
	};
	FormatEx(spec, maxlen, "hat %s", systems[effect - 1]);
}
