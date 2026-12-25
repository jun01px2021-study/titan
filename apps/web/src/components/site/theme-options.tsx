"use client";

import {
	type SiteThemeId,
	siteThemeItemId,
	siteThemeOfItem,
} from "@hype/contracts/site-themes";
import type { ThemeScene } from "@hype/contracts/theme-look";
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
import dynamic from "next/dynamic";

import { SiteThemeThumb } from "@/components/site-themes/site-theme-thumb";
import {
	useOwnDesigns,
	useOwnedSiteThemes,
	useWearSiteTheme,
} from "@/components/site-themes/use-wear-site-theme";
import { useMe } from "@/hooks/use-me";
import { useMode } from "@/hooks/use-mode";
import { useSeason, useSnowSetting } from "@/hooks/use-seasonal-theme";
import { useT } from "@/i18n/provider";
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

/** The value of a design of the player's own; no site theme has one like it. */
const ownValue = (id: string) => `own:${id}`;

// The scenes come with a profile's art, which no menu needs without a design.
const DesignThumb = dynamic(
	() => import("@/components/flair/theme-scene").then((m) => m.DesignThumb),
	{ ssr: false }
);

interface SiteThemeChoice {
	name: string;
	/** A design's scene, else a site theme; neither for "No site theme". */
	scene?: ThemeScene;
	theme?: SiteThemeId;
	value: string;
}

/** The small picture of a choice, in a box of the size `className` gives. */
function ChoiceThumb({
	choice: { scene, theme },
	className,
}: {
	choice: SiteThemeChoice;
	className: string;
}) {
	if (theme) {
		return <SiteThemeThumb className={className} theme={theme} />;
	}
	return scene ? (
		<span className={cn("block overflow-hidden", className)}>
			<DesignThumb className="size-full" scene={scene} />
		</span>
	) : (
		<CircleSlashIcon aria-hidden="true" />
	);
}

/**
 * The site themes the player owns (#1784), the designs of their own (#1947)
 * and the one worn; null without any.
 */
function useSiteThemeOption() {
	const t = useT();
	const owned = useOwnedSiteThemes();
	const designs = useOwnDesigns();
	const { data: me } = useMe();
	const { mutate } = useWearSiteTheme();
	if (!owned || owned.length + designs.length === 0) {
		return null;
	}
	const choices: SiteThemeChoice[] = [
		{ name: t("No site theme"), value: NO_THEME },
		...owned.map(({ id, name }) => ({ name, theme: id, value: id })),
		...designs.map(({ id, look, name }) => ({
			name,
			scene: look.scene,
			value: ownValue(id),
		})),
	];
	const own = me?.flair?.siteOwn;
	return {
		choices,
		choose: (value: string) => {
			const design = designs.find(({ id }) => ownValue(id) === value);
			if (design) {
				mutate({ id: design.id, look: design.look });
			} else {
				mutate(value === NO_THEME ? null : siteThemeItemId(value));
			}
		},
		value: own
			? ownValue(own.id)
			: (siteThemeOfItem(me?.flair?.siteTheme) ?? NO_THEME),
	};
}

/** Desktop: the site themes and own designs, next to the free themes. */
function SiteThemeItems({
	option: { choices, choose, value },
}: {
	option: NonNullable<ReturnType<typeof useSiteThemeOption>>;
}) {
	const t = useT();
	return (
		<>
			<DropdownMenuSeparator />
			<DropdownMenuRadioGroup
				aria-label={t("Site theme")}
				onValueChange={choose}
				value={value}
			>
				{choices.map((choice) => (
					<DropdownMenuRadioItem
						className="gap-2.5 rounded-lg py-1.5 [&_svg]:text-muted-foreground"
						key={choice.value}
						value={choice.value}
					>
						<ChoiceThumb
							choice={choice}
							className="-ml-1 h-4 w-6 shrink-0 rounded-[3px]"
						/>
						<span className="truncate">{choice.name}</span>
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
	const t = useT();
	const { choose, value } = useThemeOption();
	const siteThemes = useSiteThemeOption();
	const snow = useSnowOption();
	return (
		<DropdownMenuSub>
			<DropdownMenuSubTrigger className={rowClassName}>
				<span className={tileClassName}>
					<SunIcon />
				</span>
				{t("Theme")}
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
							{t(option.name)}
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
							{t("Snow")}
						</DropdownMenuCheckboxItem>
					</>
				) : null}
			</DropdownMenuSubContent>
		</DropdownMenuSub>
	);
}

/** Phone: the theme as a pill of icon buttons, beside the word "Theme". */
export function ThemePill() {
	const t = useT();
	const { choose, value } = useThemeOption();
	return (
		<div className="flex rounded-full bg-background/70 p-0.5 dark:bg-background/45">
			{THEMES.map((option) => (
				<button
					aria-label={t(option.name)}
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

/** Phone: the site themes and own designs under the theme pill, or nothing. */
export function SiteThemeRow() {
	const t = useT();
	const option = useSiteThemeOption();
	if (!option) {
		return null;
	}
	const { choices, choose, value } = option;
	return (
		<div className="flex items-center justify-between gap-2">
			<span className="shrink-0 font-medium text-sm">{t("Site theme")}</span>
			<div className="flex flex-wrap justify-end gap-2">
				{choices.map((choice) => (
					<button
						aria-label={choice.name}
						aria-pressed={value === choice.value}
						className={cn(
							"grid h-9 w-14 place-items-center overflow-hidden rounded-lg bg-background/70 text-muted-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring dark:bg-background/45 [&_svg]:size-4",
							value === choice.value &&
								"ring-2 ring-foreground ring-offset-2 ring-offset-muted"
						)}
						key={choice.value}
						onClick={() => choose(choice.value)}
						type="button"
					>
						<ChoiceThumb choice={choice} className="size-full" />
					</button>
				))}
			</div>
		</div>
	);
}

/** Phone: the snow switch under the theme pill, while snow can fall. */
export function ThemeSnowRow() {
	const t = useT();
	const snow = useSnowOption();
	if (!snow) {
		return null;
	}
	return (
		<div className="flex items-center justify-between gap-2">
			<span className="font-medium text-sm">{t("Snow")}</span>
			<Switch
				aria-label={t("Snow")}
				checked={snow[0]}
				onCheckedChange={(checked) => snow[1](checked)}
			/>
		</div>
	);
}
