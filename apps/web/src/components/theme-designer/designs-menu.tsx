"use client";

import { plainText } from "@hype/contracts/colour-codes";
import { Button } from "@hype/ui/components/button";
import { PopoverSheet } from "@hype/ui/components/popover-sheet";
import { SheetBody } from "@hype/ui/components/sheet-parts";
import {
	ChevronDownIcon,
	PaletteIcon,
	PlusIcon,
	Undo2Icon,
} from "lucide-react";
import { useState } from "react";

import { ConfirmDialog } from "@/components/core/confirm-button";
import { DesignThumb, ThemeThumb } from "@/components/flair/theme-scene";

import { ownedThemes, sameLook } from "./design-model";
import { DesignRow } from "./design-row";
import { draftLine } from "./draft-line";
import { PickTile } from "./pick-tile";
import { shareDesign } from "./share-design";
import { type Designer, type Working, workingOf } from "./use-designer";

/** The member's designs with the one on the page as it is now. */
function rowsOf({ designs, working }: Designer): Working[] {
	const rows = designs.flatMap((design) => {
		const row = design.id === working?.id ? working : workingOf(design);
		return row ? [row] : [];
	});
	return working && !rows.includes(working) ? [...rows, working] : rows;
}

const isChanged = ({ look, saved }: Working) =>
	saved === null || !sameLook(look, saved);

/** Where a design is worn (#1947). */
function placesOf(
	row: Working,
	{ worn, wornSite }: Pick<Designer, "worn" | "wornSite">
) {
	return {
		profile: row.id !== null && row.id === worn,
		site: row.id !== null && row.id === wornSite,
	};
}

function statusOf(row: Working, designer: Designer): string {
	const { profile, site } = placesOf(row, designer);
	if (profile) {
		return site ? "On your profile and the website" : "On your profile";
	}
	if (site) {
		return "On the website";
	}
	return isChanged(row) ? "Not saved yet" : "Saved";
}

/** What deleting a design changes, and that it cannot be undone. */
function deletionOf(row: Working | null, designer: Designer): string {
	const { profile, site } = row
		? placesOf(row, designer)
		: { profile: false, site: false };
	if (!(profile || site)) {
		return "This cannot be undone.";
	}
	const places = [profile && "your profile", site && "the website"]
		.filter(Boolean)
		.join(" and ");
	return `You wear this design now. It comes off ${places}. This cannot be undone.`;
}

const ACTION = "h-11 w-full justify-start gap-2 lg:h-10";

/** New designs: an empty start, or a theme the member owns. */
function NewDesigns({
	close,
	designer,
}: {
	close: () => void;
	designer: Designer;
}) {
	const [picking, setPicking] = useState(false);
	const themes = ownedThemes(designer.owned);
	const { full, limit } = designer;
	if (full) {
		return (
			<p className="px-2 py-1.5 text-muted-foreground text-sm">
				{limit} of {limit} designs. Delete one to make another.
			</p>
		);
	}
	const busy = designer.busy !== null;
	return (
		<>
			<Button
				className={ACTION}
				disabled={busy}
				onClick={() => {
					designer.startNew();
					close();
				}}
				variant="ghost"
			>
				<PlusIcon aria-hidden="true" />
				New design
			</Button>
			{themes.length > 0 ? (
				<Button
					aria-expanded={picking}
					className={ACTION}
					disabled={busy}
					onClick={() => setPicking((open) => !open)}
					variant="ghost"
				>
					<PaletteIcon aria-hidden="true" />
					Start from a theme I own
				</Button>
			) : null}
			{picking ? (
				<div className="grid grid-cols-2 gap-3 p-2">
					{themes.map(({ id, name }) => (
						<PickTile
							key={id}
							label={plainText(name)}
							onPick={() => {
								designer.startFrom(id, plainText(name));
								close();
							}}
							selected={false}
						>
							<ThemeThumb className="absolute inset-0 size-full" id={id} />
						</PickTile>
					))}
				</div>
			) : null}
		</>
	);
}

/** The name in the top row: it opens the list of designs. */
export function DesignsMenu({
	designer,
	working,
}: {
	designer: Designer;
	working: Working;
}) {
	const [open, setOpen] = useState(false);
	/** The design whose deletion is asked about; it stays while that closes. */
	const [deleting, setDeleting] = useState<Working | null>(null);
	const [asking, setAsking] = useState(false);
	const { busy, plus } = designer;
	const close = () => setOpen(false);
	const changed = isChanged(working);

	const list = (
		<div className="space-y-1">
			<ul aria-label="Your designs" className="space-y-1">
				{rowsOf(designer).map((row) => {
					const current = row === working;
					return (
						<DesignRow
							current={current}
							disabled={busy !== null}
							full={designer.full}
							key={row.id ?? "new"}
							name={row.name}
							onCopy={() => {
								designer.copy(row);
								close();
							}}
							onDelete={() => {
								setDeleting(row);
								setAsking(true);
								close();
							}}
							onOpen={() => {
								const design = designer.designs.find(({ id }) => id === row.id);
								if (design && !current) {
									designer.open(design);
								}
								close();
							}}
							onRename={(name) => designer.rename(row, name)}
							onShare={() => shareDesign(row)}
							readOnly={!plus}
							status={statusOf(row, designer)}
							thumb={
								<DesignThumb
									className="h-10 w-16 shrink-0 rounded-md"
									scene={row.look.scene}
								/>
							}
						/>
					);
				})}
			</ul>
			{working.saved && changed ? (
				<Button
					className={ACTION}
					disabled={busy !== null}
					onClick={() => {
						designer.revert();
						close();
					}}
					variant="ghost"
				>
					<Undo2Icon aria-hidden="true" />
					Back to the saved design
				</Button>
			) : null}
			{plus ? (
				<NewDesigns close={close} designer={designer} />
			) : (
				<p className="px-2 py-1.5 text-muted-foreground text-sm">
					Titan+ keeps up to {designer.limit} designs.
				</p>
			)}
		</div>
	);

	return (
		<>
			<PopoverSheet
				align="start"
				className="max-h-[min(36rem,80dvh)] w-88 overflow-y-auto p-2"
				fit
				label={
					<>
						<span className="min-w-0 text-left">
							<span className="block truncate font-semibold text-sm">
								{working.name}
							</span>
							<span
								aria-live="polite"
								className="block truncate font-normal text-muted-foreground text-xs"
								role="status"
							>
								{draftLine(working, designer.state)}
							</span>
						</span>
						<ChevronDownIcon aria-hidden="true" />
					</>
				}
				onOpenChange={setOpen}
				open={open}
				title="Your designs"
				trigger={
					<Button
						className="h-11 min-w-0 shrink justify-start gap-2 lg:h-10"
						variant="ghost"
					/>
				}
			>
				{(sheet) =>
					sheet ? (
						<SheetBody className="flex-auto px-3 pb-4">{list}</SheetBody>
					) : (
						list
					)
				}
			</PopoverSheet>
			<ConfirmDialog
				confirmLabel="Delete"
				description={deletionOf(deleting, designer)}
				destructive
				onConfirm={() => {
					if (deleting) {
						designer.remove(deleting.id);
					}
				}}
				onOpenChange={setAsking}
				open={asking}
				title={`Delete "${deleting?.name ?? ""}"?`}
			/>
		</>
	);
}
