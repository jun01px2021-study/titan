"use client";

import {
	DropdownMenuCheckboxItem,
	DropdownMenuRadioGroup,
	DropdownMenuRadioItem,
	DropdownMenuSeparator,
	DropdownMenuSub,
	DropdownMenuSubContent,
	DropdownMenuSubTrigger,
} from "@hype/ui/components/dropdown-menu";
import { Switch } from "@hype/ui/components/switch";
import { cn } from "@hype/ui/lib/utils";
import {
	HistoryIcon,
	LightbulbOffIcon,
	type LucideIcon,
	MonitorIcon,
	MoonIcon,
	MoonStarIcon,
	SnowflakeIcon,
	SunIcon,
} from "lucide-react";

import { useMode } from "@/hooks/use-mode";
import { useSeason, useSnowSetting } from "@/hooks/use-seasonal-theme";
import type { ModeId } from "@/lib/mode";
import { useSetSiteChoice } from "./site-choice-sync";

/**
 * The menus' themes: the six Appearance modes of Settings (lib/mode.ts),
 * Lights out (pure black) and Navy (dark blue) beside Dark (graphite).
 */
const THEMES = [
	{ icon: SunIcon, id: "light", name: "Light" },
	{ icon: MoonIcon, id: "dark", name: "Dark" },
	{ icon: LightbulbOffIcon, id: "lightsout", name: "Lights out" },
	{ icon: MoonStarIcon, id: "navy", name: "Navy" },
	{ icon: MonitorIcon, id: "system", name: "System" },
	{ icon: HistoryIcon, id: "classic", name: "Classic Titan" },
] as const satisfies readonly { icon: LucideIcon; id: ModeId; name: string }[];

function useThemeOption() {
	const { current, pick } = useMode();
	return { choose: pick, value: current ?? "system" };
}

/**
 * The snow switch while snow can fall (1 December to 15 January), else
 * nothing. It sits with the theme (#1054); Settings > Customization has it too.
 */
function useSnowOption(): [boolean, (enabled: boolean) => void] | null {
	const season = useSeason();
	const [enabled] = useSnowSetting();
	const setChoice = useSetSiteChoice();
	return season === "christmas"
		? [enabled, (on) => setChoice("siteSnow", on)]
		: null;
}

/** Desktop: the "Theme" submenu of the account and Explore menus. */
export function ThemeSubmenu({
	rowClassName,
	tileClassName,
}: {
	rowClassName: string;
	tileClassName: string;
}) {
	const { choose, value } = useThemeOption();
	const snow = useSnowOption();
	return (
		<DropdownMenuSub>
			<DropdownMenuSubTrigger className={rowClassName}>
				<span className={tileClassName}>
					<SunIcon />
				</span>
				Theme
			</DropdownMenuSubTrigger>
			<DropdownMenuSubContent className="w-44 p-1.5" sideOffset={6}>
				<DropdownMenuRadioGroup
					onValueChange={(next) => {
						const option = THEMES.find((theme) => theme.id === next);
						if (option) {
							choose(option.id);
						}
					}}
					value={value}
				>
					{THEMES.map((option) => (
						<DropdownMenuRadioItem
							className="gap-2.5 rounded-lg py-1.5 [&_svg]:text-muted-foreground"
							key={option.id}
							value={option.id}
						>
							<option.icon />
							{option.name}
						</DropdownMenuRadioItem>
					))}
				</DropdownMenuRadioGroup>
				{snow ? (
					<>
						<DropdownMenuSeparator />
						<DropdownMenuCheckboxItem
							checked={snow[0]}
							className="gap-2.5 rounded-lg py-1.5 [&_svg]:text-muted-foreground"
							onCheckedChange={(checked) => snow[1](checked)}
						>
							<SnowflakeIcon />
							Snow
						</DropdownMenuCheckboxItem>
					</>
				) : null}
			</DropdownMenuSubContent>
		</DropdownMenuSub>
	);
}

/** Phone: the theme as a pill of icon buttons, beside the word "Theme". */
export function ThemePill() {
	const { choose, value } = useThemeOption();
	return (
		<div className="flex rounded-full bg-background/70 p-0.5 dark:bg-background/45">
			{THEMES.map((option) => (
				<button
					aria-label={option.name}
					aria-pressed={value === option.id}
					className={cn(
						"grid h-8 w-9 place-items-center rounded-full text-muted-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring [&_svg]:size-4",
						value === option.id && "bg-foreground text-background"
					)}
					key={option.id}
					onClick={() => choose(option.id)}
					type="button"
				>
					<option.icon aria-hidden="true" />
				</button>
			))}
		</div>
	);
}

/** Phone: the snow switch under the theme pill, while snow can fall. */
export function ThemeSnowRow() {
	const snow = useSnowOption();
	if (!snow) {
		return null;
	}
	return (
		<div className="flex items-center justify-between gap-2">
			<span className="font-medium text-sm">Snow</span>
			<Switch
				aria-label="Snow"
				checked={snow[0]}
				onCheckedChange={(checked) => snow[1](checked)}
			/>
		</div>
	);
}
