import type { ContestEntry } from "@hype/contracts/art-contests-schemas";
import { cn } from "@hype/ui/lib/utils";

import { PlayerName } from "@/components/flair/player-name";
import { PlayerLevel } from "@/components/player/player-level";
import { PlayerPicture } from "@/components/player/player-picture";
import { PlayerLink } from "@/components/social/profile-hover";

const ROW = "flex min-w-0 max-w-full items-center gap-2 text-sm";

/** Who made an entry: a link to the profile, or plain text without one. */
export function EntryAuthor({ author }: { author: ContestEntry["author"] }) {
	const { level, name, nameColor, rebirths, steamId } = author;
	const content = (
		<>
			<PlayerPicture className="size-7" player={author} />
			<PlayerName
				className="truncate font-medium"
				nameColor={nameColor}
				steamId={steamId}
			>
				{name}
			</PlayerName>
			{steamId ? (
				<PlayerLevel level={level} rebirths={rebirths} steamId={steamId} />
			) : null}
		</>
	);
	return steamId ? (
		<PlayerLink
			className={cn(
				ROW,
				"w-fit rounded-md outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
			)}
			steamId={steamId}
		>
			{content}
		</PlayerLink>
	) : (
		<div className={ROW}>{content}</div>
	);
}
