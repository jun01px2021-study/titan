"use client";

import {
	SERVER_THEMES,
	type ServerThemeState,
	THEME_AUTO,
	THEME_NONE,
	THEME_RANDOM,
	type ThemeWhere,
	themeTitle,
} from "@hype/contracts/staff-server-themes";
import { Button } from "@hype/ui/components/button";
import { RadioGroup, RadioGroupItem } from "@hype/ui/components/radio-group";
import { cn } from "@hype/ui/lib/utils";
import { type ReactNode, useId, useState } from "react";

import { Panel, PanelTitle } from "@/components/admin/kit/surface";

import { choiceNote } from "./theme-model";
import { ThemePicture } from "./theme-picture";
import type { useChooseTheme } from "./theme-queries";

const CHOICES = [
	{
		hint: "No theme: the map as it was made",
		name: THEME_NONE,
		title: themeTitle(THEME_NONE),
	},
	{
		hint: "Another one on every map",
		name: THEME_RANDOM,
		title: themeTitle(THEME_RANDOM),
	},
	...SERVER_THEMES,
];

const WHERES: readonly { hint: string; title: string; value: ThemeWhere }[] = [
	{ hint: "Until the map ends", title: "This map now", value: "now" },
	{ hint: "Every time it runs", title: "This map always", value: "always" },
	{ hint: "Of this server", title: "Every map", value: "every" },
];

const CARD =
	"flex cursor-pointer rounded-xl bg-tint has-data-checked:bg-tint-strong has-data-checked:ring-2 has-data-checked:ring-brand";

function RadioText({ hint, title }: { hint: ReactNode; title: ReactNode }) {
	return (
		<span className="min-w-0">
			<span className="block font-medium text-sm">{title}</span>
			<span className="block text-muted-foreground text-xs">{hint}</span>
		</span>
	);
}

/** Pick a theme and where it counts; the server gets it as `sm_theme`. */
export function ThemeChooser({
	choose,
	state,
}: {
	choose: ReturnType<typeof useChooseTheme>;
	state: ServerThemeState;
}) {
	const id = useId();
	const [theme, setTheme] = useState("");
	const [where, setWhere] = useState<ThemeWhere>("now");
	const note = theme ? choiceNote(state, theme, where) : "";
	const sending = choose.isPending && choose.variables.theme !== THEME_AUTO;
	return (
		<Panel aria-label="Choose a theme">
			<form
				className="space-y-5"
				onSubmit={(event) => {
					event.preventDefault();
					if (theme) {
						choose.mutate({ map: state.map, theme, where });
					}
				}}
			>
				<PanelTitle
					hint="The light and the fog change at once. The sky picture may only show from the next map."
					title="Choose a theme"
				/>
				<RadioGroup
					aria-label="Theme"
					className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4"
					onValueChange={(value) => setTheme(String(value))}
					value={theme}
				>
					{CHOICES.map((choice) => (
						<label
							className={cn(CARD, "flex-col gap-2 p-2")}
							htmlFor={`${id}-${choice.name}`}
							key={choice.name}
						>
							<ThemePicture className="w-full" name={choice.name} />
							<span className="flex gap-2 px-1 pb-1">
								<RadioGroupItem
									className="mt-0.5"
									id={`${id}-${choice.name}`}
									value={choice.name}
								/>
								<RadioText hint={choice.hint} title={choice.title} />
							</span>
						</label>
					))}
				</RadioGroup>
				<RadioGroup
					aria-label="Where it counts"
					className="grid gap-2 sm:grid-cols-3"
					onValueChange={(value) => setWhere(value as ThemeWhere)}
					value={where}
				>
					{WHERES.map((choice) => (
						<label
							className={cn(CARD, "gap-3 px-3.5 py-3")}
							htmlFor={`${id}-${choice.value}`}
							key={choice.value}
						>
							<RadioGroupItem
								className="mt-0.5"
								id={`${id}-${choice.value}`}
								value={choice.value}
							/>
							<RadioText hint={choice.hint} title={choice.title} />
						</label>
					))}
				</RadioGroup>
				<div className="flex flex-wrap items-center gap-3">
					<Button
						busy={sending}
						disabled={!theme || choose.isPending}
						type="submit"
					>
						{theme ? `Send ${themeTitle(theme)}` : "Pick a theme first"}
					</Button>
					<p
						aria-live="polite"
						className="text-muted-foreground text-sm"
						role="status"
					>
						{note}
					</p>
				</div>
			</form>
		</Panel>
	);
}
