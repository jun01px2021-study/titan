// What floats over a player's head, and where (#1445). SHARED: titles
// (titan-hud), emotes and the AFK sprite (titan-effects), legend names
// (titan-legends) and anything new, such as names over robots. Use these
// functions instead of a fixed height, so everything keeps the same gap above
// the head at every player size and nothing overlaps.
//
// From the feet up:
//   head top   the player's hull (82 units, 62 crouched) times the model scale
//   gap        TITAN_OVERHEAD_GAP, the same at every size
//   text       a point_worldtext: its origin is the line the letters stand on,
//              so the letters go up from there
//   gap        TITAN_OVERHEAD_STACK_GAP
//   icon       an env_sprite: its origin is its centre. Without a text it
//              takes the text's place just above the head. Size it with
//              Titan_OverheadSetIcon only: a plain sprite scale is wrong.
//
// `scale` is always the player's model scale (Titan_OverheadPlayerScale); text
// and icons grow with it between TITAN_OVERHEAD_MIN_FACTOR and _MAX_FACTOR.
// `textBase` and `iconBase` are the size at scale 1.0. Heights are above the
// player's origin: with the entity parented to the player, teleport it to
// { 0, 0, height }. Write only when the scale or the crouch changed.
//
// A title may be resized by its owner (#1676): use Titan_OverheadTitleBase as
// its `textBase`. Percent and player scale together stay between the same two
// factors.
//
// All functions but the readers and Titan_OverheadSetIcon at the end are pure rules, tested by
// tests/test-titan-overhead.sp.
#if defined _titan_overhead_included
 #endinput
#endif
#define _titan_overhead_included

#include <sdktools>

#define TITAN_OVERHEAD_STAND_HULL 82.0 // the game's player hull at scale 1.0
#define TITAN_OVERHEAD_DUCK_HULL 62.0
#define TITAN_OVERHEAD_GAP 4.0         // head top to the letters or the icon
#define TITAN_OVERHEAD_STACK_GAP 4.0   // text to the icon above it
#define TITAN_OVERHEAD_TITLE_SIZE 7.5  // a title's text size at scale 1.0, as the names over legends and charged robots.
                                       // In third person the crosshair is about 98 units up: a title ends below it (#1615)
#define TITAN_OVERHEAD_SIZE_NORMAL 100 // a title's own size in percent (#1676). The limits are @hype/contracts/title-size's:
#define TITAN_OVERHEAD_SIZE_MIN 75     // still readable,
#define TITAN_OVERHEAD_SIZE_MAX 150    // and the letters still end below the third person crosshair
#define TITAN_OVERHEAD_ICON_SIZE 32.0  // an emote's or the AFK sprite's size at scale 1.0
#define TITAN_OVERHEAD_ICON_STEP 0.25  // TF2 sends a sprite's scale in steps of this,
#define TITAN_OVERHEAD_ICON_MOST 64.0  // up to this
#define TITAN_OVERHEAD_MIN_FACTOR 0.75 // text and icons stay readable over a tiny player
#define TITAN_OVERHEAD_MAX_FACTOR 2.0  // and do not fill the screen over a boss
#define TITAN_OVERHEAD_MIN_SCALE 0.1   // a player scale outside this is not believed
#define TITAN_OVERHEAD_MAX_SCALE 10.0
#define TITAN_OVERHEAD_TEXT_BELOW 0.1  // TF2 Build letters under their line, per unit of text size
#define TITAN_OVERHEAD_TEXT_ABOVE 0.85 // and above it, accents included

/** A usable player scale: a bad value (0, negative) counts as the normal size. */
stock float Titan_OverheadScale(float scale)
{
	if (!(scale > 0.0)) // NaN too
	{
		return 1.0;
	}
	if (scale < TITAN_OVERHEAD_MIN_SCALE)
	{
		return TITAN_OVERHEAD_MIN_SCALE;
	}
	return scale > TITAN_OVERHEAD_MAX_SCALE ? TITAN_OVERHEAD_MAX_SCALE : scale;
}

/** How much bigger or smaller than normal a text or icon is drawn: the player's scale within the limits. */
stock float Titan_OverheadFactor(float scale)
{
	float factor = Titan_OverheadScale(scale);
	if (factor < TITAN_OVERHEAD_MIN_FACTOR)
	{
		return TITAN_OVERHEAD_MIN_FACTOR;
	}
	return factor > TITAN_OVERHEAD_MAX_FACTOR ? TITAN_OVERHEAD_MAX_FACTOR : factor;
}

/** A usable title size in percent (#1676): nothing or a bad value (0, negative) is the normal size, the rest within the limits. */
stock int Titan_OverheadTitlePercent(int percent)
{
	if (percent <= 0)
	{
		return TITAN_OVERHEAD_SIZE_NORMAL;
	}
	if (percent < TITAN_OVERHEAD_SIZE_MIN)
	{
		return TITAN_OVERHEAD_SIZE_MIN;
	}
	return percent > TITAN_OVERHEAD_SIZE_MAX ? TITAN_OVERHEAD_SIZE_MAX : percent;
}

/**
 * The `textBase` of a title its owner set to `percent` of the normal size (#1676), over a player of
 * this scale: TITAN_OVERHEAD_TITLE_SIZE at 100. The text it gives stays within the limits of a
 * normal title over the smallest and the biggest player.
 */
stock float Titan_OverheadTitleBase(float scale, int percent)
{
	int usable = Titan_OverheadTitlePercent(percent);
	if (usable == TITAN_OVERHEAD_SIZE_NORMAL)
	{
		return TITAN_OVERHEAD_TITLE_SIZE;
	}
	float factor = Titan_OverheadFactor(scale);
	return TITAN_OVERHEAD_TITLE_SIZE * Titan_OverheadFactor(factor * float(usable) / 100.0) / factor;
}

/** The top of the player's head above their feet. */
stock float Titan_OverheadHeadTop(float scale, bool ducked)
{
	return (ducked ? TITAN_OVERHEAD_DUCK_HULL : TITAN_OVERHEAD_STAND_HULL) * Titan_OverheadScale(scale);
}

/** The point_worldtext size of a text that is `textBase` over a player of normal size. */
stock float Titan_OverheadTextSize(float scale, float textBase = TITAN_OVERHEAD_TITLE_SIZE)
{
	return textBase * Titan_OverheadFactor(scale);
}

/** Where that text's origin goes: 86.75 units for a title over a standing player of normal size. */
stock float Titan_OverheadTextHeight(float scale, bool ducked, float textBase = TITAN_OVERHEAD_TITLE_SIZE)
{
	return Titan_OverheadHeadTop(scale, ducked) + TITAN_OVERHEAD_GAP
		+ TITAN_OVERHEAD_TEXT_BELOW * Titan_OverheadTextSize(scale, textBase);
}

/** The top of that text's letters. */
stock float Titan_OverheadTextTop(float scale, bool ducked, float textBase = TITAN_OVERHEAD_TITLE_SIZE)
{
	return Titan_OverheadTextHeight(scale, ducked, textBase)
		+ TITAN_OVERHEAD_TEXT_ABOVE * Titan_OverheadTextSize(scale, textBase);
}

/**
 * The size (units) of an icon that is `iconBase` over a player of normal size, as players see it:
 * on the next step TF2 sends, and never over its limit.
 */
stock float Titan_OverheadIconSize(float scale, float iconBase = TITAN_OVERHEAD_ICON_SIZE)
{
	float size = RoundToCeil(iconBase * Titan_OverheadFactor(scale) / TITAN_OVERHEAD_ICON_STEP) * TITAN_OVERHEAD_ICON_STEP;
	return size > TITAN_OVERHEAD_ICON_MOST ? TITAN_OVERHEAD_ICON_MOST : size;
}

/** Where that icon's centre goes: above the text when the player has one (`titled`), else just above the head. */
stock float Titan_OverheadIconHeight(float scale, bool ducked, bool titled, float iconBase = TITAN_OVERHEAD_ICON_SIZE,
	float textBase = TITAN_OVERHEAD_TITLE_SIZE)
{
	float bottom = titled
		? Titan_OverheadTextTop(scale, ducked, textBase) + TITAN_OVERHEAD_STACK_GAP
		: Titan_OverheadHeadTop(scale, ducked) + TITAN_OVERHEAD_GAP;
	return bottom + 0.5 * Titan_OverheadIconSize(scale, iconBase);
}

/** The scale `client` (in game) is drawn at now, made usable. */
stock float Titan_OverheadPlayerScale(int client)
{
	return HasEntProp(client, Prop_Send, "m_flModelScale")
		? Titan_OverheadScale(GetEntPropFloat(client, Prop_Send, "m_flModelScale")) : 1.0;
}

/** `client` (in game) is crouched, or on the way down. */
stock bool Titan_OverheadDucked(int client)
{
	return (GetEntityFlags(client) & FL_DUCKING) != 0;
}

/**
 * Draws `sprite` (a spawned env_sprite) `size` units big, whatever the size of its texture. A plain
 * sprite scale counts the texture's pixels, and TF2 sends it in steps of 0.25: a 128 px emote set to
 * 0.1 was drawn at 0.25, 32 units instead of 12.8, over the title (#1445).
 */
stock void Titan_OverheadSetIcon(int sprite, float size)
{
	SetEntProp(sprite, Prop_Send, "m_bWorldSpaceScale", 1);
	SetEntPropFloat(sprite, Prop_Send, "m_flSpriteScale", size);
}
