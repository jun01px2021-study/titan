"use client";

// The picture of what a squad sends when it is no robot (#1618): the sentry
// gun as the game's HUD draws it, the others by a plain icon.

import { cn } from "@hype/ui/lib/utils";
import { BoxesIcon, PersonStandingIcon, SkullIcon } from "lucide-react";

import { RobotIcon } from "./robot-face";

const LOOKS = {
	botnpc: {
		className: "bg-sky-500/15 text-sky-700 dark:text-sky-300",
		Icon: PersonStandingIcon,
	},
	halloweenboss: {
		className: "bg-purple-500/15 text-purple-700 dark:text-purple-300",
		Icon: SkullIcon,
	},
	pointtemplate: {
		className: "bg-teal-500/15 text-teal-700 dark:text-teal-300",
		Icon: BoxesIcon,
	},
} as const;

const SIZES = {
	lg: "size-12 rounded-xl",
	md: "size-9 rounded-lg",
} as const;

const lookOf = (name: string) =>
	Object.entries(LOOKS).find(([key]) => key === name.toLowerCase())?.[1];

/** Decoration: its name stands beside it or on the button around it. */
export function OtherIcon({
	name,
	size = "md",
}: {
	/** Its key in the file: "HalloweenBoss". */
	name: string;
	size?: keyof typeof SIZES;
}) {
	const look = lookOf(name);
	if (!look) {
		return <RobotIcon face={{ giant: false, look: "sentry" }} size={size} />;
	}
	return (
		<span
			aria-hidden
			className={cn(
				"flex shrink-0 items-center justify-center",
				SIZES[size],
				look.className
			)}
		>
			<look.Icon className="size-3/5" />
		</span>
	);
}
