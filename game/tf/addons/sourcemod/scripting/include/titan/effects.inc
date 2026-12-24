// Natives of titan-effects (items domain, docs/game/ARCHITECTURE.md §10.1, §15.2).
// Item effects that other plugins trigger: the inventory's "Use"
// button (titan-items), the spray consumable, the Encore Ticket's REM check
// and the Emote Enlarger (titan-consumables). titan-hud plays the effect of an Unusual emote or
// AFK sprite around it.
// Optional dependency: include with REQUIRE_PLUGIN undefined and guard calls
// with LibraryExists(TITAN_EFFECTS_LIBRARY).
#if defined _titan_effects_included
 #endinput
#endif
#define _titan_effects_included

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
}
#endif
