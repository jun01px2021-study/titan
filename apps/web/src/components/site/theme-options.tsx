"use client";

import { siteThemeItemId, siteThemeOfItem } from "@hype/contracts/site-themes";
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
	CircleSlashIcon,
	HistoryIcon,
	LightbulbOffIcon,
	type LucideIcon,
	MonitorIcon,
	MoonIcon,
	MoonStarIcon,
	SnowflakeIcon,
	SunIcon,
} from "lucide-react";

import { SiteThemeThumb } from "@/components/site-themes/site-theme-thumb";
import {
	useOwnedSiteThemes,
	useWearSiteTheme,
} from "@/components/site-themes/use-wear-site-theme";
import { useMe } from "@/hooks/use-me";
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

/** The value of "No site theme" in the menu's list. */
const NO_THEME = "none";

/** The site themes the player owns (#1784) and the one worn; none owned: null. */
function useSiteThemeOption() {
	const owned = useOwnedSiteThemes();
	const { data: me } = useMe();
	const { mutate } = useWearSiteTheme();
	return owned && owned.length > 0
		? {
				choose: (id: string) =>
					mutate(id === NO_THEME ? null : siteThemeItemId(id)),
				owned,
				value: siteThemeOfItem(me?.flair?.siteTheme) ?? NO_THEME,
			}
		: null;
}

/** Desktop: the owned site themes, next to the free themes. */
function SiteThemeItems({
	option: { choose, owned, value },
}: {
	option: NonNullable<ReturnType<typeof useSiteThemeOption>>;
}) {
	return (
		<>
			<DropdownMenuSeparator />
			<DropdownMenuRadioGroup
				aria-label="Site theme"
				onValueChange={choose}
				value={value}
			>
				<DropdownMenuRadioItem
					className="gap-2.5 rounded-lg py-1.5 [&_svg]:text-muted-foreground"
					value={NO_THEME}
				>
					<CircleSlashIcon />
					No site theme
				</DropdownMenuRadioItem>
				{owned.map(({ id, name }) => (
					<DropdownMenuRadioItem
						className="gap-2.5 rounded-lg py-1.5 [&_svg]:text-muted-foreground"
						key={id}
						value={id}
					>
						<SiteThemeThumb
							className="-ml-1 h-4 w-6 shrink-0 rounded-[3px]"
							theme={id}
						/>
						{name}
					</DropdownMenuRadioItem>
				))}
			</DropdownMenuRadioGroup>
		</>
	);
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
	const siteThemes = useSiteThemeOption();
	const snow = useSnowOption();
	return (
		<DropdownMenuSub>
			<DropdownMenuSubTrigger className={rowClassName}>
				<span className={tileClassName}>
					<SunIcon />
				</span>
				Theme
			</DropdownMenuSubTrigger>
			<DropdownMenuSubContent
				className={cn("p-1.5", siteThemes ? "w-52" : "w-44")}
				sideOffset={6}
			>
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
				{siteThemes ? <SiteThemeItems option={siteThemes} /> : null}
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

/** Phone: the owned site themes under the theme pill, or nothing. */
export function SiteThemeRow() {
	const option = useSiteThemeOption();
	if (!option) {
		return null;
	}
	const { choose, owned, value } = option;
	return (
		<div className="flex items-center justify-between gap-2">
			<span className="shrink-0 font-medium text-sm">Site theme</span>
			<div className="flex flex-wrap justify-end gap-2">
				{[{ id: NO_THEME, name: "No site theme" } as const, ...owned].map(
					({ id, name }) => (
						<button
							aria-label={name}
							aria-pressed={value === id}
							className={cn(
								"grid h-9 w-14 place-items-center overflow-hidden rounded-lg bg-background/70 text-muted-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring dark:bg-background/45 [&_svg]:size-4",
								value === id &&
									"ring-2 ring-foreground ring-offset-2 ring-offset-muted"
							)}
							key={id}
							onClick={() => choose(id)}
							type="button"
						>
							{id === NO_THEME ? (
								<CircleSlashIcon aria-hidden="true" />
							) : (
								<SiteThemeThumb className="size-full" theme={id} />
							)}
						</button>
					)
				)}
			</div>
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
