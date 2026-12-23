"use client";

import type { PlayerSettingKey } from "@hype/contracts/player-settings";
import { Button } from "@hype/ui/components/button";
import { Switch } from "@hype/ui/components/switch";
import { cn } from "@hype/ui/lib/utils";

import {
	PlayerSettingRow,
	SaveNote,
} from "@/components/core/player-setting-rows";
import {
	OptionSelect,
	SettingRow,
	SettingsCard,
	SettingsSkeleton,
} from "@/components/core/setting-controls";
import { PreviewFrame } from "@/components/core/setting-preview/frame";
import { SettingPreview } from "@/components/core/setting-preview/setting-preview";
import {
	usePlayerSettings,
	useSavePlayerSettings,
} from "@/components/core/use-player-settings";
import { ShowOthersRow } from "@/components/flair/flair-settings";
import { MusicSettingRow } from "@/components/seasonal/music/music-setting-row";
import { SnowSettingRow } from "@/components/seasonal/snow-toggle";
import { LogoMark } from "@/components/site/logo";
import { NavbarPicker } from "@/components/site/navbar-picker";
import { QueryError } from "@/components/site/query-state";
import { TeamPicker } from "@/components/site/team-picker";
import { useLook } from "@/hooks/use-look";
import { useMode } from "@/hooks/use-mode";
import { openCustomise } from "@/hooks/use-nav-layout";
import {
	type Accent,
	accentToAccount,
	DEFAULT_ACCENT,
	isLiteLook,
	type Look,
	parseLite,
} from "@/lib/accent";
import { MODES, type Mode } from "@/lib/mode";
import {
	optionLabel,
	patchOf,
	sentenceLabel,
	settingOf,
	settingsIn,
} from "@/lib/player-settings";
import { SETTING_NOTES, settingAnchor, themeRows } from "@/lib/settings-index";
import { playSfx, useSfxMuted } from "@/lib/sfx";

const LOOK_SETTINGS = settingsIn("look", "site");
const LOOK_KEYS = LOOK_SETTINGS.map(({ key }) => key);
const THEME_ROWS = themeRows(LOOK_SETTINGS);
const nameOf = (key: PlayerSettingKey) => sentenceLabel(settingOf(key).label);
const LITE_OPTIONS = [
	{
		label: "Auto",
		note: "Turns on by itself on a slow device",
		value: "auto",
	},
	{ label: "On", value: "on" },
	{ label: "Off", value: "off" },
];

/** What the mode does, and what "Auto" chose for this device. */
function liteNote(look: Look): string {
	const does =
		"For slow phones and PCs: still pictures instead of 3D, no moving effects, no blur, and videos wait for you. Saved on this device.";
	if (look.lite !== "auto") {
		return does;
	}
	return `${does} ${isLiteLook(look) ? "On now, because this device looks slow." : "Off now."}`;
}

const accentName = (accent: Accent) =>
	optionLabel("accent", accentToAccount(accent));

/** The page and card colours each tile shows, fixed, whatever the theme is. */
const TILE: Record<number, { page: string; card: string; line: string }> = {
	0: { card: "", line: "", page: "" },
	1: {
		card: "bg-[oklch(0.245_0.009_245)]",
		line: "bg-white/25",
		page: "bg-[oklch(0.17_0.008_245)]",
	},
	2: {
		card: "bg-[oklch(0.95_0.007_245)]",
		line: "bg-black/15",
		page: "bg-white",
	},
	3: {
		card: "bg-[oklch(0.215_0.007_245)]",
		line: "bg-white/25",
		page: "bg-black",
	},
	4: { card: "bg-[#21262d]", line: "bg-white/25", page: "bg-[#1b1f26]" },
	5: {
		card: "bg-[oklch(0.235_0.03_260)]",
		line: "bg-white/25",
		page: "bg-[oklch(0.155_0.026_262)]",
	},
};

function MiniPage({ dark }: { dark: number }) {
	const tile = TILE[dark] ?? TILE[2];
	const { look } = useLook();
	// Classic Titan's default accent is the old site's sky blue, not today's.
	const brand =
		dark === 4 && look.accent === DEFAULT_ACCENT ? "bg-[#3db4f2]" : "bg-brand";
	return (
		<span
			aria-hidden="true"
			className={cn("flex h-full w-full gap-1.5 p-2", tile?.page)}
		>
			<span className="flex w-3 flex-col items-center gap-1 pt-0.5">
				<span className={cn("size-2 rounded-full", brand)} />
				<span className={cn("h-1 w-2 rounded-full", tile?.line)} />
				<span className={cn("h-1 w-2 rounded-full", tile?.line)} />
			</span>
			<span className="flex flex-1 flex-col gap-1">
				<span className={cn("h-1.5 w-2/3 rounded-full", tile?.line)} />
				<span className={cn("flex-1 rounded-md p-1", tile?.card)}>
					<span className={cn("block h-1.5 w-1/2 rounded-full", brand)} />
				</span>
			</span>
		</span>
	);
}

function ModeTile({
	mode,
	active,
	onPick,
	disabled,
}: {
	mode: Mode;
	active: boolean;
	onPick: () => void;
	disabled?: boolean;
}) {
	return (
		<button
			aria-pressed={active}
			className="group/mode flex flex-col gap-2 rounded-2xl p-1.5 text-left outline-none transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring aria-pressed:bg-muted"
			disabled={disabled}
			onClick={onPick}
			type="button"
		>
			<PreviewFrame active={active}>
				{mode.dark === 0 ? (
					<span className="absolute inset-0 flex">
						<span className="w-1/2 overflow-hidden">
							<span className="block h-full w-[200%]">
								<MiniPage dark={2} />
							</span>
						</span>
						<span className="relative w-1/2 overflow-hidden">
							<span className="absolute inset-y-0 right-0 block h-full w-[200%]">
								<MiniPage dark={3} />
							</span>
						</span>
					</span>
				) : (
					<span className="absolute inset-0 flex">
						<MiniPage dark={mode.dark} />
					</span>
				)}
			</PreviewFrame>
			<span className="px-1 pb-0.5 font-semibold text-sm">
				{optionLabel("appearance", mode.id)}
			</span>
		</button>
	);
}

/** A small slice of the site in the current look: it changes as you pick. */
function Preview() {
	const { look } = useLook();
	return (
		<div
			aria-label="Preview"
			className="flex gap-3 overflow-hidden rounded-2xl bg-background p-3 sm:p-4"
			role="img"
		>
			<div className="flex w-10 shrink-0 flex-col items-center gap-2.5 pt-0.5">
				<LogoMark className="size-8" small />
				<span className="grid size-10 place-items-center rounded-full bg-muted">
					<span className="h-2.5 w-4 rounded-sm bg-foreground" />
				</span>
				<span className="h-2.5 w-4 rounded-sm bg-foreground/30" />
				<span className="h-2.5 w-4 rounded-sm bg-foreground/30" />
			</div>
			<div className="min-w-0 flex-1 space-y-3">
				<div className="flex flex-wrap items-baseline justify-between gap-x-3">
					<p className="font-display font-extrabold text-2xl uppercase leading-tight">
						Payload race
					</p>
					<span className="font-semibold text-brand-text text-sm">
						{accentName(look.accent)}
					</span>
				</div>
				<div className="rounded-xl bg-card p-3">
					<div className="flex items-center justify-between gap-3 text-sm">
						<span className="font-semibold">Badwater Basin</span>
						<span className="rounded-full bg-brand px-2 py-0.5 font-bold text-[11px] text-brand-foreground">
							2X XP
						</span>
					</div>
					<div className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-tint">
						<div className="h-full w-2/3 rounded-full bg-brand" />
					</div>
					<div className="mt-3 flex items-center gap-3">
						<span className="inline-flex h-8 items-center rounded-full bg-brand px-3.5 font-bold text-brand-foreground text-xs">
							Join server
						</span>
						<span className="font-semibold text-brand-text text-xs underline underline-offset-4">
							View players
						</span>
					</div>
				</div>
			</div>
		</div>
	);
}

export function CustomizationSettings() {
	const { data, error, isPending, refetch } = usePlayerSettings({
		onFocus: true,
	});
	const { look, setLook } = useLook();
	const { current, pick } = useMode();
	const [sfxMuted, setSfxMuted] = useSfxMuted();
	const save = useSavePlayerSettings();
	if (isPending) {
		return <SettingsSkeleton rows={4} />;
	}
	if (!data) {
		return (
			<QueryError
				error={error}
				onRetry={refetch}
				title="Couldn't load your settings"
			/>
		);
	}
	return (
		<SettingsCard
			action={<SaveNote keys={LOOK_KEYS} />}
			description="Make the site yours. Changes show at once and follow you to every device you sign in on."
			id="theme"
			title="Theme"
		>
			<div className="pt-1 pb-4">
				<Preview />
			</div>
			<div className="space-y-3 py-4" id={settingAnchor("accent")}>
				<div className="space-y-0.5">
					<p className="font-medium text-sm">{nameOf("accent")}</p>
					<p className="text-muted-foreground text-xs">
						Buttons, links, badges and highlights. The first four are the TF2
						team colours.
					</p>
				</div>
				<TeamPicker className="-mx-1.5" nameOf={accentName} set="all" />
			</div>
			<div className="space-y-3 py-4" id={settingAnchor("appearance")}>
				<div className="space-y-0.5">
					<p className="font-medium text-sm">{nameOf("appearance")}</p>
					<p className="text-muted-foreground text-xs">
						Dark is a soft graphite. Lights out is pure black, best on OLED
						screens. Navy is a deep dark blue. Classic Titan is the blue slate
						of the old site.
					</p>
				</div>
				<div className="-mx-1.5 grid grid-cols-3 gap-1 sm:grid-cols-6">
					{MODES.map((mode) => (
						<ModeTile
							active={current === mode.id}
							key={mode.id}
							mode={mode}
							onPick={() => pick(mode.id)}
						/>
					))}
				</div>
			</div>
			<NavbarPicker />
			<SettingRow
				description="Put the menu in your own order and hide the pages you do not use."
				id="setting-menu"
				label="Menu"
			>
				<Button
					className="rounded-full"
					onClick={(event) => openCustomise(event.currentTarget)}
					size="sm"
					variant="secondary"
				>
					Customise
				</Button>
			</SettingRow>
			<SettingRow
				className="max-md:hidden"
				description="On a wide window the menu stands right beside the page with its labels shown, not at the far left. Full width and Quiet look place the menu themselves. Saved on this device."
				id="setting-nav-dock"
				label="Menu beside the page"
				preview={<SettingPreview id="nav-dock" value={look.navDock} />}
			>
				<Switch
					aria-label="Menu beside the page"
					checked={look.navDock}
					disabled={look.fullWidth || look.quiet}
					onCheckedChange={(navDock) => setLook({ navDock })}
				/>
			</SettingRow>
			{THEME_ROWS.map((setting) => (
				<PlayerSettingRow
					description={SETTING_NOTES[setting.key]}
					key={setting.key}
					label={sentenceLabel(setting.label)}
					locked={data.lockedSettings.includes(setting.key)}
					lockedOptions={data.lockedOptions[setting.key]}
					onChange={(value, onSaved) => {
						if (setting.key === "fullWidth") {
							setLook({ fullWidth: value === true });
						}
						save.mutate(patchOf(setting.key, value), {
							onSuccess: onSaved,
						});
					}}
					setting={setting}
					value={data.values[setting.key]}
				/>
			))}
			<SettingRow
				description="One calm column: a menu of words, your device's own font, thin lines instead of cards, and no side panels. Saved on this device."
				id="setting-quiet"
				label="Quiet look"
				preview={<SettingPreview id="quiet" value={look.quiet} />}
			>
				<Switch
					aria-label="Quiet look"
					checked={look.quiet}
					onCheckedChange={(quiet) => setLook({ quiet })}
				/>
			</SettingRow>
			<SettingRow
				description={liteNote(look)}
				id="setting-lite"
				label="Low performance mode"
				preview={<SettingPreview id="lite" value={isLiteLook(look)} />}
			>
				<OptionSelect
					aria-label="Low performance mode"
					onChange={(value) =>
						// "Auto" looks at the device again.
						setLook({ lite: parseLite(String(value)), liteAuto: false })
					}
					options={LITE_OPTIONS}
					value={look.lite}
				/>
			</SettingRow>
			<SnowSettingRow />
			<MusicSettingRow />
			<SettingRow
				description="Play sounds when you open crates and buy things."
				id="setting-sfx"
				label="Sounds"
			>
				<Switch
					aria-label="Sounds"
					checked={!sfxMuted}
					onCheckedChange={(on) => {
						setSfxMuted(!on);
						if (on) {
							playSfx("tick");
						}
					}}
				/>
			</SettingRow>
			<ShowOthersRow
				checked={look.flairOthers}
				onChange={(flairOthers) => setLook({ flairOthers })}
			/>
		</SettingsCard>
	);
}
