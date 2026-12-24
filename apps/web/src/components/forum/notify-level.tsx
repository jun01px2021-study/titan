"use client";

import type { ForumNotifyLevel } from "@hype/contracts/forum";
import { OptionSelect } from "@hype/ui/components/option-select";
import { cn } from "@hype/ui/lib/utils";
import { BellIcon, BellOffIcon, BellRingIcon } from "lucide-react";
import { TAP_AREA } from "@/lib/tap-area";

const OPTIONS: { label: string; note: string; value: ForumNotifyLevel }[] = [
	{ label: "Watching", note: "Every reply", value: "watching" },
	{ label: "Normal", note: "Replies to you, mentions", value: "normal" },
	{ label: "Muted", note: "Nothing", value: "muted" },
];

const ICONS = {
	muted: BellOffIcon,
	normal: BellIcon,
	watching: BellRingIcon,
} as const;

/** What a thread tells the player: a menu, a bottom drawer on phones (#1232). */
export function NotifyLevelSelect({
	level,
	onChange,
}: {
	level: ForumNotifyLevel;
	onChange: (level: ForumNotifyLevel) => void;
}) {
	const Icon = ICONS[level];
	return (
		<div className="flex items-center gap-1.5">
			<Icon aria-hidden className="size-4 shrink-0 text-muted-foreground" />
			<OptionSelect
				aria-label="Thread notifications"
				className={cn("w-28", TAP_AREA)}
				onValueChange={onChange}
				options={OPTIONS}
				value={level}
			/>
		</div>
	);
}
