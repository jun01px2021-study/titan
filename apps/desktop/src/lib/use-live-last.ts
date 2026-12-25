import { GLOBAL_CHANNEL } from "@hype/contracts/chat-limits";
import type { LiveLasts } from "@hype/site/components/chat/channel-last";
import { useLasts } from "@hype/site/components/chat/use-lasts";
import { useEffect } from "react";

import { useActivity } from "./activity";
import { listenToChannel } from "./chat-transport";

const ignore = () => undefined;

/**
 * The newest message of every channel while the list shows (`enabled`) and
 * the window is in front, from the list's own stream, as on the website. In
 * between, and without a stream, the list's own reads bring it.
 */
export function useLiveLast(enabled: boolean): {
	emotes: Record<string, string>;
	lasts: LiveLasts;
} {
	const { emotes, handlers, lasts } = useLasts();
	const open = useActivity() === "active" && enabled;
	useEffect(
		() =>
			open
				? listenToChannel(
						GLOBAL_CHANNEL,
						null,
						{
							...handlers,
							onMap: ignore,
							onMembers: ignore,
							onPresence: ignore,
							onStatus: ignore,
						},
						{ list: true }
					)
				: undefined,
		[handlers, open]
	);
	return { emotes, lasts };
}
