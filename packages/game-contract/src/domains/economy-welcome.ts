// The welcome boost (#1716): the notice of the join that starts it, and of the
// starting credits once a new player gets them. What runs now is `profile.welcomeBoost` (../foundation.ts).
import { z } from "zod";

import { UnixSeconds } from "../common";

/**
 * Notice of a welcome boost that starts with this `session.start` (in its
 * batch answer), or of the starting credits, paid with a `counters.delta`. The player is often still loading then: titan-api keeps it
 * and shows it once they are in. Payload `WelcomeBoostNotice`.
 */
export const ECONOMY_WELCOME_BOOST_NOTICE = "economy.welcomeBoost";

export const WelcomeBoostNotice = z.object({
	days: z.number().int().min(1),
	/** `new`: first join ever. `returning`: back after a long break. */
	kind: z.enum(["new", "returning"]),
	/** Extra XP in percent. */
	pct: z.number().int().min(0),
	/** The chat line, ready to show: what they get and until when, in their own time zone. */
	text: z.string(),
	until: UnixSeconds,
});
export type WelcomeBoostNotice = z.infer<typeof WelcomeBoostNotice>;
