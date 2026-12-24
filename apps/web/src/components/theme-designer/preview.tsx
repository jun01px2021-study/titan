"use client";

import type { FlairLoadout } from "@hype/contracts/flair-catalog";
import type { ThemeLook } from "@hype/contracts/theme-look";
import { ToggleGroup, ToggleGroupItem } from "@hype/ui/components/toggle-group";
import { cn } from "@hype/ui/lib/utils";
import {
	type LucideIcon,
	MonitorIcon,
	MoonIcon,
	SmartphoneIcon,
	SunIcon,
} from "lucide-react";
import { type ReactNode, useState } from "react";

import type { Device } from "./fit-frame";
import { PreviewFrame } from "./preview-frame";
import { type PreviewPlayer, PreviewProfile } from "./preview-profile";

interface Choice<T extends string> {
	icon: LucideIcon;
	label: string;
	value: T;
}

const DEVICES: readonly Choice<Device>[] = [
	{ icon: MonitorIcon, label: "Desktop", value: "desktop" },
	{ icon: SmartphoneIcon, label: "Phone", value: "phone" },
];
const TIMES: readonly Choice<"dark" | "light">[] = [
	{ icon: SunIcon, label: "Light", value: "light" },
	{ icon: MoonIcon, label: "Dark", value: "dark" },
];

/** One of the preview's switches. */
function Switch<T extends string>({
	choices,
	iconOnly,
	label,
	onPick,
	value,
}: {
	choices: readonly Choice<T>[];
	iconOnly: boolean;
	label: string;
	onPick: (value: T) => void;
	value: T;
}) {
	return (
		<ToggleGroup
			aria-label={label}
			className="rounded-xl bg-popover/90 p-1 shadow-sm backdrop-blur-sm"
			onValueChange={([next]) => {
				const choice = choices.find((item) => item.value === next);
				if (choice) {
					onPick(choice.value);
				}
			}}
			spacing={1}
			value={[value]}
		>
			{choices.map(({ icon: Icon, label: name, value: item }) => (
				<ToggleGroupItem
					aria-label={iconOnly ? name : undefined}
					className={iconOnly ? "size-11" : "h-8 px-2.5"}
					key={item}
					value={item}
				>
					<Icon aria-hidden="true" />
					{iconOnly ? null : <span>{name}</span>}
				</ToggleGroupItem>
			))}
		</ToggleGroup>
	);
}

/** The member's profile in the unsaved look, with its switches. */
export function Preview({
	actions,
	className,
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
	const device = wide ? picked : "phone";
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
				<PreviewProfile flair={flair} look={look} player={player} />
			</PreviewFrame>
			<div className="absolute top-2 right-2 flex gap-2 lg:top-3 lg:right-3">
				{wide ? (
					<Switch
						choices={DEVICES}
						iconOnly={false}
						label="Screen"
						onPick={setPicked}
						value={device}
					/>
				) : null}
				<Switch
					choices={TIMES}
					iconOnly={!wide}
					label="Light or dark"
					onPick={(next) => onDark(next === "dark")}
					value={dark ? "dark" : "light"}
				/>
				{actions}
			</div>
		</section>
	);
}
