import { cn } from "@hype/ui/lib/utils";
import type { Route } from "next";
import type { UserHit } from "@/components/core/types";
import { PlayerLevel, PlayerRole } from "@/components/player/player-level";
import { PlayerPicture } from "@/components/player/player-picture";
import { ReadFlairName } from "@/components/player/read-flair-name";
import { PlayerLink } from "@/components/social/profile-hover";

export const profileHref = (steamId: string) => `/u/${steamId}` as Route;

export function UserAvatar({
	user,
	className,
}: {
	user: Pick<UserHit, "avatar" | "name"> &
		Partial<Pick<UserHit, "flair" | "steamId">>;
	className?: string;
}) {
	return <PlayerPicture className={cn("size-7", className)} player={user} />;
}

/** What a chip needs; flair and level it was not given are read by `steamId`. */
type ChipUser = Partial<UserHit> &
	Pick<UserHit, "avatar" | "name" | "nameColor" | "steamId">;

/** Avatar, name and level, linking to the profile. Name colours only apply to valid hex values. */
export function UserChip({
	user,
	showLevel = true,
	className,
}: {
	user: ChipUser;
	showLevel?: boolean;
	className?: string;
}) {
	return (
		<PlayerLink
			className={cn(
				"inline-flex min-w-0 items-center gap-2 hover:underline",
				className
			)}
			steamId={user.steamId}
		>
			<UserAvatar user={user} />
			<ReadFlairName
				birthday={user.birthday}
				className="truncate font-medium text-sm"
				flair={user.flair}
				nameColor={user.nameColor}
				steamId={user.steamId}
				tags={user.tags}
				title={user.title}
			>
				{user.name || user.steamId}
			</ReadFlairName>
			{showLevel ? (
				<PlayerLevel
					level={user.level}
					rebirths={user.rebirths}
					steamId={user.steamId}
				/>
			) : (
				<PlayerRole marks steamId={user.steamId} />
			)}
		</PlayerLink>
	);
}
