// Which webhook each feed posts to. The addresses are secrets and live only
// in the server's environment. An unset one switches its feed off.
import type { DiscordFeed } from "@hype/db";
import { ENV } from "../../env.server";

export const WEBHOOK_RE =
	/^https:\/\/(?:canary\.|ptb\.)?discord(?:app)?\.com\/api\/(?:v\d+\/)?webhooks\/\d+\/[\w-]+$/;

const settings: Record<DiscordFeed, () => string | undefined> = {
	activity: () => ENV.DISCORD_ACTIVITY_WEBHOOK_URL,
	announcements: () => ENV.DISCORD_ANNOUNCEMENTS_WEBHOOK_URL,
	events: () => ENV.DISCORD_EVENTS_WEBHOOK_URL,
	forum: () => ENV.DISCORD_FORUM_WEBHOOK_URL,
	raids: () => ENV.DISCORD_RAIDS_WEBHOOK_URL || ENV.DISCORD_EVENTS_WEBHOOK_URL,
	"steam-group": () => ENV.DISCORD_STEAM_GROUP_WEBHOOK_URL,
	"tf2-news": () => ENV.DISCORD_TF2_NEWS_WEBHOOK_URL,
	tickets: () => ENV.SUPPORT_DISCORD_WEBHOOK_URL,
	votes: () => ENV.WORKSHOP_DISCORD_WEBHOOK_URL,
	x: () => ENV.DISCORD_X_WEBHOOK_URL,
};

/** The feed's webhook, or null when the feed is off. */
export function feedWebhook(feed: DiscordFeed): string | null {
	const url = settings[feed]()?.trim();
	return url && WEBHOOK_RE.test(url) ? url : null;
}
