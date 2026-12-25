"use client";

import type { ChatChannel } from "@hype/contracts/chat";
import { cn } from "@hype/ui/lib/utils";
import { GlobeIcon, ServerIcon } from "lucide-react";

import { Flag } from "@/components/core/flag";
import { MapPicture } from "@/components/servers/map-picture";
import { flagFile } from "@/lib/flags";

import { countryCode } from "./channel-identity";

export type ChannelAvatarSize = "lg" | "md" | "sm";

/**
 * The circle, its icon and the flag on its bottom right corner. `notch` cuts
 * the picture round the flag, so the thin ring between them is the row's own
 * colour on every background, also while the row is hovered or picked.
 */
const SIZES: Record<
	ChannelAvatarSize,
	{ circle: string; flag: string; icon: string; notch: string; px: number }
> = {
	lg: {
		circle: "size-11",
		flag: "size-[18px]",
		icon: "size-5",
		notch:
			"[mask-image:radial-gradient(circle_at_37px_37px,transparent_11px,black_11.5px)]",
		px: 44,
	},
	md: {
		circle: "size-10",
		flag: "size-4",
		icon: "size-5",
		notch:
			"[mask-image:radial-gradient(circle_at_34px_34px,transparent_10px,black_10.5px)]",
		px: 40,
	},
	sm: {
		circle: "size-7",
		flag: "size-3",
		icon: "size-3.5",
		notch:
			"[mask-image:radial-gradient(circle_at_24px_24px,transparent_7.5px,black_8px)]",
		px: 28,
	},
};

/** A `?channel=` link opens before the list says what the server plays. */
const isUnknown = (channel: ChatChannel) =>
	channel.joinable && !(channel.map || channel.name);

/**
 * A channel's round avatar (titantf/titan#2036): the globe on the brand fill
 * for Global; for a server the picture of the map it plays now, with its
 * country's flag in a small circle on the corner. Decorative: the name, region
 * and map are written beside it.
 */
export function ChannelAvatar({
	channel,
	size = "lg",
	className,
}: {
	channel: ChatChannel;
	size?: ChannelAvatarSize;
	className?: string;
}) {
	const s = SIZES[size];
	if (channel.kind === "global") {
		return (
			<span
				aria-hidden="true"
				className={cn(
					"grid shrink-0 place-items-center rounded-full bg-brand text-brand-foreground",
					s.circle,
					className
				)}
			>
				<GlobeIcon className={s.icon} />
			</span>
		);
	}
	const code = countryCode(channel);
	const flag = flagFile(code) ? code : null;
	const picture = cn("size-full rounded-full", flag && s.notch);
	return (
		<span
			aria-hidden="true"
			className={cn("relative block shrink-0", s.circle, className)}
		>
			{isUnknown(channel) ? (
				<span
					className={cn(
						"grid place-items-center bg-tint-strong text-muted-foreground",
						picture
					)}
				>
					<ServerIcon className={s.icon} />
				</span>
			) : (
				<MapPicture
					className={picture}
					height={s.px}
					map={channel.map}
					px={s.px}
					width={s.px}
				/>
			)}
			{flag ? (
				<Flag
					className={cn("absolute -right-0.5 -bottom-0.5 rounded-full", s.flag)}
					code={flag}
				/>
			) : null}
		</span>
	);
}
