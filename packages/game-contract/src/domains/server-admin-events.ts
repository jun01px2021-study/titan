// Domain contract: server-admin, the Event host role over the head (#836).
//
// Event host is no title a player owns or wears: it marks the host of an
// approved event, only while that event runs and only on the game server set
// for it in the event editor. The `eventhosts` section lists the hosts of the
// events on the calling server that run now or start soon, with their times,
// so `titan-hud` puts "Event host" over the host's head at the start and takes
// it off at the end to the second, between bootstrap refreshes (5 min). A
// cancelled or removed event and a host change leave the list at the next
// refresh, and the role goes with them.
// After changing this file run `bun run game:gen-sp` and `bun run game:gen-docs`.
import { z } from "zod";

import { ObjectIdString, SteamId64, UnixSeconds } from "../common";
import { defineServerSection } from "../registry";

/** Hosts listed at most (events on one server at once, and the next ones). */
export const EVENT_HOSTS_MAX = 8;

export const EventHostEntry = z
	.object({
		/** End of the event (unix seconds); an all-day event ends 24 h after its start. */
		endAt: UnixSeconds,
		eventId: ObjectIdString,
		/** Start of the event (unix seconds). */
		startAt: UnixSeconds,
		/** SteamID64 of the host. */
		steamId: SteamId64,
	})
	.strict();

export const EventHostsSection = z
	.object({
		/** Running events first, then the next to start; at most EVENT_HOSTS_MAX. */
		hosts: z.array(EventHostEntry).max(EVENT_HOSTS_MAX),
	})
	.strict();

export const eventHostsSection = defineServerSection({
	description:
		'Event host role (#836): the hosts of the approved events set on this server (`Event.serverIp` is its `host:port`, or its bare host when no other server has it) that run now or start within 15 minutes, with start and end. `titan-hud` shows "Event host" over a listed host\'s head only between start and end; nobody owns or wears it as a title.',
	domain: "server-admin",
	name: "eventhosts",
	schema: EventHostsSection,
});
