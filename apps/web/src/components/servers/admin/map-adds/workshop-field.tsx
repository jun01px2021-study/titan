"use client";

import { workshopUrl } from "@hype/contracts/staff-map-adds";
import { Button } from "@hype/ui/components/button";
import {
	Field,
	FieldDescription,
	FieldError,
	FieldLabel,
} from "@hype/ui/components/field";
import { Input } from "@hype/ui/components/input";
import { Spinner } from "@hype/ui/components/spinner";
import { useId } from "react";

import { errorMessage } from "@/lib/api-client";
import { formatBytes } from "@/lib/format";
import { isSubmitEnter } from "@/lib/keys";

import { MapThumb } from "../map-library-card";
import type { WorkshopPick } from "./use-workshop-pick";

const INPUT = "h-11 md:h-9";

/** Paste a Workshop link, see what it is, and confirm the map's file name. */
export function WorkshopField({
	pick,
	showMissing,
}: {
	pick: WorkshopPick;
	/** After a try to add it: also say that the map name is still empty. */
	showMissing: boolean;
}) {
	const id = useId();
	const { item } = pick;
	const linkProblem =
		pick.textProblem ||
		(pick.error
			? errorMessage(pick.error, "Steam did not answer. Try again.")
			: "");
	const nameProblem = pick.map || showMissing ? pick.mapProblem : null;
	return (
		<div className="space-y-4">
			<Field data-invalid={linkProblem ? true : undefined}>
				<FieldLabel htmlFor={`${id}-link`}>Workshop link or number</FieldLabel>
				<div className="flex gap-2">
					<Input
						aria-describedby={
							linkProblem
								? `${id}-link-hint ${id}-link-error`
								: `${id}-link-hint`
						}
						aria-invalid={linkProblem ? true : undefined}
						autoComplete="off"
						className={INPUT}
						id={`${id}-link`}
						inputMode="url"
						onChange={(event) => pick.setText(event.target.value)}
						onKeyDown={(event) => {
							if (isSubmitEnter(event)) {
								event.preventDefault();
								pick.lookUp();
							}
						}}
						value={pick.text}
					/>
					<Button
						className="h-11 px-4 md:h-9"
						disabled={pick.loading}
						onClick={pick.lookUp}
						type="button"
						variant="outline"
					>
						{pick.loading ? <Spinner data-icon="inline-start" /> : null}
						Look up
					</Button>
				</div>
				<FieldDescription id={`${id}-link-hint`}>
					The address of the map&apos;s page on the Steam Workshop, or only the
					number at its end.
				</FieldDescription>
				{linkProblem ? (
					<FieldError id={`${id}-link-error`}>{linkProblem}</FieldError>
				) : null}
			</Field>
			{item ? (
				<>
					<WorkshopItem item={item} map={pick.map} />
					<Field data-invalid={nameProblem ? true : undefined}>
						<FieldLabel htmlFor={`${id}-map`}>Map name</FieldLabel>
						<Input
							aria-describedby={
								nameProblem
									? `${id}-map-hint ${id}-map-error`
									: `${id}-map-hint`
							}
							aria-invalid={nameProblem ? true : undefined}
							autoCapitalize="none"
							autoComplete="off"
							className={INPUT}
							id={`${id}-map`}
							onChange={(event) => pick.setMap(event.target.value)}
							spellCheck={false}
							value={pick.map}
						/>
						<FieldDescription id={`${id}-map-hint`}>
							The name of its .bsp file, without the ending. Servers and pools
							use this name, so check it on the Workshop page.
						</FieldDescription>
						{nameProblem ? (
							<FieldError id={`${id}-map-error`}>{nameProblem}</FieldError>
						) : null}
					</Field>
				</>
			) : null}
		</div>
	);
}

/** What Steam says about it: picture, title, size and its page. */
function WorkshopItem({
	item,
	map,
}: {
	item: NonNullable<WorkshopPick["item"]>;
	/** The map name staff typed. */
	map: string;
}) {
	return (
		<div className="flex flex-col gap-3 rounded-xl bg-tint p-3 sm:flex-row sm:items-center">
			<MapThumb
				className="rounded-lg sm:w-48"
				map={map || item.title}
				url={item.pictureUrl}
			/>
			<div className="min-w-0 space-y-1">
				<p className="break-words font-semibold">{item.title}</p>
				{item.size > 0 ? (
					<p className="text-muted-foreground text-sm tabular-nums">
						{formatBytes(item.size)}
					</p>
				) : null}
				<a
					className="inline-flex min-h-11 items-center text-muted-foreground text-sm underline underline-offset-4 hover:text-foreground md:min-h-0"
					href={workshopUrl(item.id)}
					rel="noopener"
					target="_blank"
				>
					Open it on Steam
				</a>
			</div>
		</div>
	);
}
