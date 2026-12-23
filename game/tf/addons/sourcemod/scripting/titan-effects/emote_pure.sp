// titan-effects: rules of the AFK sprite, without game calls. Included by
// titan-effects.sp before emote.sp, and by tests/test-titan-effects.sp, which
// runs these functions inside SourceMod (`bun run game:test:sm`).
//
// The AFK sprite reflects the player's state right now. Every path that draws
// it (the idle forward, the delayed spawn check, the respawn and uncloak
// restores) asks EmotePure_MayDraw first, and a sweep every second clears it
// from anyone EmotePure_SweepClears picks out. A player who was seen doing
// something (damage, build, disguise, taunt, chat) within the grace time is
// not AFK, even if the idle detector missed that input. `!afk` is the player's own
// word (#1418): actions seen around it (the chat line itself, a Sentry Gun's or
// afterburn's damage) do not count; titan-players ends it when they move or shoot.

/** Seconds after a seen action during which the AFK sprite is not drawn. */
#define EMOTE_AFK_GRACE 30.0

/**
 * May this sprite be drawn now? Equipped emotes always may. The AFK sprite
 * only while the idle detector reports the player idle and the last seen
 * action is older than `grace` (a negative `sinceAction` means none seen).
 */
stock bool EmotePure_MayDraw(bool afkSprite, bool idle, float sinceAction, float grace)
{
	if (!afkSprite)
	{
		return true;
	}
	if (!idle)
	{
		return false;
	}
	return sinceAction < 0.0 || sinceAction >= grace;
}

/** The `sinceAction` of the rules: none seen (-1.0) while the player is AFK by `!afk`. */
stock float EmotePure_SinceAction(bool manualAfk, float sinceAction)
{
	return manualAfk ? -1.0 : sinceAction;
}

/**
 * Is the player AFK for the sprite? By `!afk`, or when the shared state and the
 * idle detector (`detectorIdle`, true without one) agree: a player who is back
 * for either of them has no sprite (#918).
 */
stock bool EmotePure_IsAfk(bool manualAfk, bool sharedAfk, bool detectorIdle)
{
	return manualAfk || (sharedAfk && detectorIdle);
}

/**
 * Should the sweep clear the player's AFK sprite? `afkSprite` is whether the
 * remembered sprite (drawn, or kept for the next spawn or uncloak) is the AFK
 * one. True when that sprite may no longer be drawn.
 */
stock bool EmotePure_SweepClears(bool afkSprite, bool idle, float sinceAction, float grace)
{
	return afkSprite && !EmotePure_MayDraw(true, idle, sinceAction, grace);
}

/**
 * Should a spawn restore the remembered sprite? An AFK sprite is never
 * restored as such: the spawn check draws it again only if the player is
 * still idle by then.
 */
stock bool EmotePure_RestoreOnSpawn(bool hasSprite, bool afkSprite)
{
	return hasSprite && !afkSprite;
}
