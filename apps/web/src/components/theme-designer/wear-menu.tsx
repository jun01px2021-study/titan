"use client";

import { plainText } from "@hype/contracts/colour-codes";
import { findFlairItem } from "@hype/contracts/flair-catalog";
import type { ThemeDesignPlace } from "@hype/contracts/theme-designs";
import { Button } from "@hype/ui/components/button";
import { PopoverSheet } from "@hype/ui/components/popover-sheet";
import { SheetBody } from "@hype/ui/components/sheet-parts";
import { Switch } from "@hype/ui/components/switch";
import { ChevronDownIcon } from "lucide-react";
import { useId, useState } from "react";

import { PLACE_KIND, PLACE_WORN } from "./designs-api";
import type { Designer, Working } from "./use-designer";

const PLACES: readonly {
	line: string;
	place: ThemeDesignPlace;
	title: string;
}[] = [
	{
		line: "Everyone who opens your profile sees it.",
		place: "profile",
		title: "Profile",
	},
	{
		line: "Only you see it, on every page. The frame, nameplate and banner stay on your profile.",
		place: "site",
		title: "Whole website",
	},
];

/** What else is worn in a place now: another design or a theme of the shop. */
function otherIn(
	{ designs, equipped, ...designer }: Designer,
	place: ThemeDesignPlace
): string {
	const worn = designer[PLACE_WORN[place]];
	const item = equipped[PLACE_KIND[place]];
	return (
		designs.find(({ id }) => id === worn)?.name ??
		plainText(item === undefined ? undefined : findFlairItem(item)?.name)
	);
}

function PlaceRow({
	designer,
	disabled,
	line,
	on,
	onChange,
	place,
	title,
}: {
	designer: Designer;
	disabled: boolean;
	line: string;
	on: boolean;
	onChange: (on: boolean) => void;
	place: ThemeDesignPlace;
	title: string;
}) {
	const id = useId();
	const other = on ? "" : otherIn(designer, place);
	return (
		<li className="flex min-h-14 items-center gap-4 py-2">
			<label className="min-w-0 flex-1" htmlFor={id}>
				<span className="block font-medium text-sm">{title}</span>
				<span className="block text-muted-foreground text-xs">{line}</span>
				{other ? (
					<span className="block truncate text-muted-foreground text-xs">
						Now: {other}
					</span>
				) : null}
			</label>
			<Switch
				checked={on}
				disabled={disabled}
				id={id}
				onCheckedChange={onChange}
			/>
		</li>
	);
}

/**
 * Where the design on the page is worn (#1947): on the profile, on the whole
 * website, or on both. Each place can wear another design.
 */
export function WearMenu({
	className,
	designer,
	working,
}: {
	className?: string;
	designer: Designer;
	working: Working;
}) {
	/** The switch that was pressed: it moves at once, the answer comes later. */
	const [moving, setMoving] = useState<{
		on: boolean;
		place: ThemeDesignPlace;
	} | null>(null);
	const { busy } = designer;
	const isWorn = (place: ThemeDesignPlace) =>
		working.id !== null && working.id === designer[PLACE_WORN[place]];
	const anywhere = PLACES.some(({ place }) => isWorn(place));

	const list = (
		<ul>
			{PLACES.map(({ line, place, title }) => (
				<PlaceRow
					designer={designer}
					disabled={busy !== null}
					key={place}
					line={line}
					on={moving?.place === place ? moving.on : isWorn(place)}
					onChange={async (on) => {
						setMoving({ on, place });
						await designer.wear(place, on);
						setMoving(null);
					}}
					place={place}
					title={title}
				/>
			))}
		</ul>
	);

	return (
		<PopoverSheet
			align="end"
			className="w-80 px-4 py-2"
			fit
			label={
				<>
					Wear
					<ChevronDownIcon aria-hidden="true" />
				</>
			}
			title="Where to wear it"
			trigger={
				<Button
					className={className}
					variant={anywhere ? "secondary" : "default"}
				/>
			}
		>
			{(sheet) =>
				sheet ? (
					<SheetBody className="flex-auto px-4 pb-4">{list}</SheetBody>
				) : (
					list
				)
			}
		</PopoverSheet>
	);
}
