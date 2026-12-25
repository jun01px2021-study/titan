// Natives of titan-effects (items domain, docs/game/ARCHITECTURE.md §10.1, §15.2).
// Item effects that other plugins trigger: the inventory's "Use"
// button (titan-items), the spray consumable, the Encore Ticket's REM check
// and the Emote Enlarger (titan-consumables), the Entrance Theme of a joining
// player (titan-players) and the sound of a mentioned one (titan-chat). titan-hud plays the effect of an Unusual emote or AFK sprite around it.
// Optional dependency: include with REQUIRE_PLUGIN undefined and guard calls
// with LibraryExists(TITAN_EFFECTS_LIBRARY).
#if defined _titan_effects_included
 #endinput
#endif
#define _titan_effects_included

#include <titan/royale-emote>

#define TITAN_EFFECTS_LIBRARY "titan-effects"

/**
 * Show an emote (item function = sprite name under
 * materials/Titan2/Content/Items/emote/) above the client's head, or on the
 * next spawn when dead. Returns false when the function is not a valid name.
 */
native bool TitanEffects_Emote(int client, const char[] itemFunction);

/** Open the spray menu (equipped spray slots 1–8). */
native void TitanEffects_ShowSprayMenu(int client);

/**
 * True when the client has a round-end music (REM) equipped that can play
 * (the Encore Ticket of titan-consumables needs one, titantf/titan#928).
 */
native bool TitanEffects_HasRem(int client);

/**
 * The emote or AFK sprite over the client's head: the entity at its middle, which
 * moves with it and is gone with it, or -1 when there is none. `unusual` gets the
 * effect of an Unusual one, "<hat|taunt|weapon> <particle system>", or "".
 */
native int TitanEffects_HeadSprite(int client, char[] unusual, int maxlen);

/**
 * Draw the client's emotes twice as large for `seconds`, from the one that is up
 * now (the Emote Enlarger of titan-consumables, titantf/titan#275); 0.0 or less
 * switches it off. The AFK sprite keeps its size. Ends when the client leaves and
 * with the map.
 */
native void TitanEffects_EnlargeEmote(int client, float seconds);

/**
 * The player turned Server Music on or off with !music or !settings
 * (titantf/titan#218). A change on the website comes as the `settings` section
 * update instead (TitanAPI_OnPlayerSectionUpdated).
 */
forward void TitanEffects_OnMusicChanged(int client, bool on);

/**
 * Put a TF2 effect around every emote of the client, from the one that is up now
 * (the Royale Emotes of titan-consumables, titantf/titan#287): a number of
 * <titan/royale-emote>, ROYALE_RANDOM for a new one with each emote, or ROYALE_NONE
 * for the emotes' own Unusual effects again. The AFK sprite keeps its own. Ends
 * when the client leaves and with the map.
 */
native void TitanEffects_SetRoyaleEmote(int client, int effect);

/** What TitanEffects_SetRoyaleEmote last set for the client, ROYALE_NONE without one. */
native int TitanEffects_GetRoyaleEmote(int client);

/**
 * Play the client's Entrance Theme (titantf/titan#303) to the players who hear
 * them, once for a join: titan-players calls it with the "joined from" line.
 * Returns false when they wear none or theirs played moments ago.
 */
native bool TitanEffects_PlayEntranceTheme(int client);

/**
 * Play the client's mention sound (titantf/titan#2013) to the client alone:
 * titan-chat calls it for a mentioned player, who does not block or mute the
 * author, at most once every 2 seconds. Returns false when they hear none.
 */
native bool TitanEffects_PlayMentionSound(int client);

public SharedPlugin __pl_titan_effects =
{
	name = TITAN_EFFECTS_LIBRARY,
	file = "titan-effects.smx",
#if defined REQUIRE_PLUGIN
	required = 1,
#else
	required = 0,
#endif
};

#if !defined REQUIRE_PLUGIN
public void __pl_titan_effects_SetNTVOptional()
{
	MarkNativeAsOptional("TitanEffects_Emote");
	MarkNativeAsOptional("TitanEffects_ShowSprayMenu");
	MarkNativeAsOptional("TitanEffects_HasRem");
	MarkNativeAsOptional("TitanEffects_HeadSprite");
	MarkNativeAsOptional("TitanEffects_EnlargeEmote");
	MarkNativeAsOptional("TitanEffects_SetRoyaleEmote");
	MarkNativeAsOptional("TitanEffects_GetRoyaleEmote");
	MarkNativeAsOptional("TitanEffects_PlayEntranceTheme");
	MarkNativeAsOptional("TitanEffects_PlayMentionSound");
}
#endif
