"use client";

import type { ChatAuthor } from "@hype/contracts/chat";
import { type FlairLoadout, wearFlair } from "@hype/contracts/flair-catalog";
import { pieceRef } from "@hype/contracts/flair-piece-id";
import { usePhone } from "@hype/ui/hooks/use-media-query";
import { useTheme } from "next-themes";
import { useState } from "react";

import { MessageGroup } from "@/components/chat/message-bubbles";
import { PlayerName } from "@/components/flair/player-name";
import { AuthorAvatar } from "@/components/social/author";
import { ProfileHoverBody } from "@/components/social/profile-hover-body";
import type { Device } from "@/components/theme-designer/fit-frame";
import { PreviewFrame } from "@/components/theme-designer/preview-frame";
import { previewPlayerOf } from "@/components/theme-designer/preview-player";
import {
	PreviewHeader,
	PreviewPage,
	type PreviewPlayer,
	usePreviewProfile,
} from "@/components/theme-designer/preview-profile";
import {
	DeviceSwitch,
	TimeSwitch,
} from "@/components/theme-designer/preview-switch";
import { useMe } from "@/hooks/use-me";

const LINE = "Anyone up for a round on Dustbowl?";
const LEVEL_BUCKETS = 9;

/** One line of the website's chat. */
function ChatLine({
	flair,
	level,
	player,
}: {
	flair: FlairLoadout;
	level: number;
	player: PreviewPlayer;
}) {
	const author: ChatAuthor = {
		avatar: player.avatar,
		badge: null,
		flair,
		level,
		levelBucket: Math.min(LEVEL_BUCKETS, Math.floor(level / 10)),
		name: player.name,
		nameColor: player.nameColor ?? "",
		steamId: player.steamId,
		userId: null,
	};
	const [sent] = useState(() => new Date().toISOString());
	return (
		<MessageGroup
			author={author}
			canModerate={false}
			emotes={{}}
			msgs={[
				{
					author,
					channel: "global",
					createdAt: sent,
					id: "preview",
					map: "",
					message: LINE,
					mine: false,
					serverName: "",
					web: true,
				},
			]}
			onDelete={() => undefined}
			showServer={false}
			side="other"
		/>
	);
}

/** The card that opens on a player's name. */
function Popover({
	flair,
	player,
}: {
	flair: FlairLoadout;
	player: PreviewPlayer;
}) {
	return (
		<div className="w-72 max-w-full rounded-2xl bg-popover p-4 text-popover-foreground shadow-lg">
			{player.steamId ? (
				<ProfileHoverBody flair={flair} steamId={player.steamId} />
			) : (
				<div className="flex items-center gap-3">
					<AuthorAvatar
						author={{ ...player, flair, plus: false }}
						className="size-14"
					/>
					<PlayerName
						className="block truncate font-semibold"
						flair={flair}
						steamId={player.steamId}
					>
						{player.name}
					</PlayerName>
				</div>
			)}
		</div>
	);
}

/**
 * A nameplate, a frame or a name style (#1630) where players will meet it: on
 * the player's own profile, on the card of their name and in a chat line. By
 * day and by night, on a desktop and on a phone.
 */
export function LookPreview({ look }: { look: string }) {
	const { data: me } = useMe();
	const { resolvedTheme } = useTheme();
	const [night, setNight] = useState<boolean | null>(null);
	const [picked, setPicked] = useState<Device>("phone");
	const phone = usePhone();
	const dark = night ?? resolvedTheme === "dark";
	const device = phone ? "phone" : picked;
	const player = previewPlayerOf(me);
	const read = usePreviewProfile(player.steamId);
	const kind = pieceRef(look)?.kind;
	const worn = read.profile?.user.flair ?? me?.flair ?? {};
	const flair = kind ? wearFlair(worn, kind, look) : worn;
	const header = (
		<PreviewHeader flair={flair} key="header" player={player} read={read} />
	);
	const small = [
		<ChatLine
			flair={flair}
			key="chat"
			level={me?.level ?? 1}
			player={player}
		/>,
		<Popover flair={flair} key="popover" player={player} />,
	];
	return (
		<div className="space-y-3">
			<div className="flex flex-wrap justify-end gap-2">
				{phone ? null : <DeviceSwitch device={device} onDevice={setPicked} />}
				<TimeSwitch dark={dark} iconOnly={phone} onDark={setNight} />
			</div>
			<PreviewFrame
				className="h-[45dvh] rounded-xl bg-muted lg:h-136"
				dark={dark}
				device={device}
				fill={phone}
				title="Preview of your profile, your card and a chat line"
			>
				<PreviewPage flair={flair} steamId={player.steamId}>
					{/* A phone's preview is low: the two small ones fit in it. A
					 * nameplate is not on the profile's top, only in the line. */}
					{phone || kind === "nameplate"
						? [...small, header]
						: [header, ...small]}
				</PreviewPage>
			</PreviewFrame>
		</div>
	);
}
