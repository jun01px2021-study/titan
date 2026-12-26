import { cn } from "@hype/ui/lib/utils";
import { PlayerPicture } from "@/components/player/player-picture";
import { ReadFlairName } from "@/components/player/read-flair-name";
import { PlayerBadges } from "@/components/player/row-badges";
import { PlayerLink } from "@/components/social/profile-hover";
import type { CasinoUser } from "./types";

const HEX_AVATAR_RE = /^[a-f0-9]{40}$/i;

/** Legacy avatars were Steam avatar hashes or full URLs. */
export function avatarUrl(
	avatar: string | null | undefined
): string | undefined {
	if (!avatar) {
		return;
	}
	if (avatar.startsWith("http")) {
		return avatar;
	}
	if (HEX_AVATAR_RE.test(avatar)) {
		return `https://avatars.steamstatic.com/${avatar}_medium.jpg`;
	}
}

/** On a narrow seat the name gets the whole line and the level goes under it. */
const ON_SEAT =
	"@max-[34rem]/seats:relative @max-[34rem]/seats:flex-wrap @max-[34rem]/seats:gap-y-0 @max-[34rem]/seats:pl-7 @max-[34rem]/seats:[&>:first-child]:absolute @max-[34rem]/seats:[&>:first-child]:top-0 @max-[34rem]/seats:[&>:first-child]:left-0 @max-[34rem]/seats:[&>:nth-child(2)]:basis-full";

/**
 * Avatar, coloured name and level, linking to the profile. The players around a
 * table are in a container named `seats`, see `ON_SEAT`.
 */
export function UserChip({
	user,
	className,
	marks,
	size = "sm",
}: {
	user: CasinoUser | null | undefined;
	className?: string;
	/** Off in a narrow row, where the badges would push out the name. */
	marks?: false;
	size?: "sm" | "default";
}) {
	if (!user) {
		return <span className="text-muted-foreground">Unknown</span>;
	}
	return (
		<PlayerLink
			className={cn(
				"inline-flex min-w-0 max-w-full items-center gap-2 hover:underline",
				ON_SEAT,
				className
			)}
			steamId={user.steamId}
		>
			<PlayerPicture
				className={size === "sm" ? "size-5" : "size-7"}
				player={{ ...user, avatar: avatarUrl(user.avatar) }}
			/>
			<ReadFlairName
				className="truncate font-medium"
				nameColor={user.nameColor}
				steamId={user.steamId}
			>
				{user.name || "Unnamed"}
			</ReadFlairName>
			<PlayerBadges
				marks={marks ?? (size === "sm" ? "icon" : true)}
				steamId={user.steamId}
			/>
		</PlayerLink>
	);
}
