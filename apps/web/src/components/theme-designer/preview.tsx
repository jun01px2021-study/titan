"use client";

import type { FlairLoadout } from "@hype/contracts/flair-catalog";
import type { ThemeLook } from "@hype/contracts/theme-look";
import { cn } from "@hype/ui/lib/utils";
import dynamic from "next/dynamic";
import { type ReactNode, useState } from "react";

import type { Device } from "./fit-frame";
import { PreviewFrame } from "./preview-frame";
import { type PreviewPlayer, PreviewProfile } from "./preview-profile";
import { DeviceSwitch, TimeSwitch } from "./preview-switch";

// The player card and all it reads, from the first look at it on.
const PreviewPopover = dynamic(
	() => import("./preview-popover").then((m) => m.PreviewPopover),
	{ ssr: false }
);

const THEME_DEVICES: readonly Device[] = ["desktop", "phone", "card"];
/** A phone has no room to show a desktop. */
const PHONE_DEVICES: readonly Device[] = ["phone", "card"];

/** The member's profile in the unsaved look, with its switches. */
export function Preview({
	actions,
	className,
	corner,
	dark,
	flair,
	look,
	onDark,
	player,
	wide,
}: {
	/** What else sits on the scene (a phone's "Surprise me"). */
	actions?: ReactNode;
	className?: string;
	/** What sits at the bottom of the preview (a phone's undo and redo). */
	corner?: ReactNode;
	dark: boolean;
	flair: FlairLoadout;
	look: ThemeLook;
	/** Light or dark: also the set of colors being edited. */
	onDark: (dark: boolean) => void;
	player: PreviewPlayer;
	/** There is room for the desktop and the phone; else it is a phone. */
	wide: boolean;
}) {
	const [picked, setPicked] = useState<Device>("desktop");
	const device = wide || picked === "card" ? picked : "phone";
	return (
		<section
			aria-label="Preview"
			className={cn("relative overflow-hidden bg-muted", className)}
		>
			<PreviewFrame
				className="size-full"
				dark={dark}
				device={device}
				fill={!wide}
				title="Preview of your profile"
			>
				{device === "card" ? (
					<PreviewPopover flair={flair} look={look} player={player} />
				) : (
					<PreviewProfile flair={flair} look={look} player={player} />
				)}
			</PreviewFrame>
			<div className="absolute top-2 right-2 flex gap-2 lg:top-3 lg:right-3">
				<DeviceSwitch
					device={device}
					devices={wide ? THEME_DEVICES : PHONE_DEVICES}
					iconOnly={!wide}
					onDevice={setPicked}
				/>
				<TimeSwitch dark={dark} iconOnly={!wide} onDark={onDark} />
				{actions}
			</div>
			{corner ? <div className="absolute bottom-2 left-2">{corner}</div> : null}
		</section>
	);
}
