"use client";

import { ToggleGroup, ToggleGroupItem } from "@hype/ui/components/toggle-group";
import { cn } from "@hype/ui/lib/utils";
import {
	GlobeIcon,
	IdCardIcon,
	type LucideIcon,
	MonitorIcon,
	MoonIcon,
	SmartphoneIcon,
	SunIcon,
} from "lucide-react";

import type { Device } from "./fit-frame";

interface Choice<T extends string> {
	icon: LucideIcon;
	label: string;
	value: T;
}

const DEVICES: readonly Choice<Device>[] = [
	{ icon: MonitorIcon, label: "Desktop", value: "desktop" },
	{ icon: SmartphoneIcon, label: "Phone", value: "phone" },
	{ icon: IdCardIcon, label: "Player card", value: "card" },
	{ icon: GlobeIcon, label: "Website", value: "site" },
];
const TIMES: readonly Choice<"dark" | "light">[] = [
	{ icon: SunIcon, label: "Light", value: "light" },
	{ icon: MoonIcon, label: "Dark", value: "dark" },
];

/** One of a preview's switches. */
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
					className={cn(
						// The plain chosen colour is the bar's own in the dark (#1891).
						"aria-pressed:bg-brand aria-pressed:text-brand-foreground",
						iconOnly ? "size-11" : "h-8 px-2.5"
					)}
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

const SCREENS: readonly Device[] = ["desktop", "phone"];

/** The preview on a desktop or on a phone, or what else `devices` names. */
export const DeviceSwitch = ({
	device,
	devices = SCREENS,
	iconOnly = false,
	onDevice,
}: {
	device: Device;
	devices?: readonly Device[];
	iconOnly?: boolean;
	onDevice: (device: Device) => void;
}) => (
	<Switch
		choices={DEVICES.filter(({ value }) => devices.includes(value))}
		iconOnly={iconOnly}
		label="What to preview"
		onPick={onDevice}
		value={device}
	/>
);

/** The preview by day or by night. */
export const TimeSwitch = ({
	dark,
	iconOnly = false,
	onDark,
}: {
	dark: boolean;
	iconOnly?: boolean;
	onDark: (dark: boolean) => void;
}) => (
	<Switch
		choices={TIMES}
		iconOnly={iconOnly}
		label="Light or dark"
		onPick={(next) => onDark(next === "dark")}
		value={dark ? "dark" : "light"}
	/>
);
