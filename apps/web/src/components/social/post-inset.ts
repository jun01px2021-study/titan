/**
 * The parts of a post's page (the post, its sort row, its comments) pad
 * their sides by 16px themselves: a row's hover fill needs that room. The
 * post dialog has one side inset for all it shows, so there it names that
 * padding `--post-bleed` and these parts reach back out by as much: their
 * text lines up with the reply box and the Insights, and nothing is padded
 * twice. On the page itself the variable is not set, and this does nothing.
 * The "Couldn't load comments" box has no padding of its own: it stays in.
 */
export const POST_BLEED =
	"-mx-(--post-bleed,0px) **:data-[slot=empty]:mx-(--post-bleed,0px) **:data-[slot=empty]:w-auto";
