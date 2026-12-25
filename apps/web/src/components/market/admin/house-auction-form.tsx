"use client";

import { DAY_MS } from "@hype/contracts/auction-rules";
import type { CreateHouseAuctionBody } from "@hype/contracts/auctions";
import { shownName } from "@hype/contracts/colour-codes";
import type { ItemDef } from "@hype/contracts/inventory";
import { Button } from "@hype/ui/components/button";
import { Field, FieldDescription, FieldLabel } from "@hype/ui/components/field";
import { Input } from "@hype/ui/components/input";
import { Label } from "@hype/ui/components/label";
import { Switch } from "@hype/ui/components/switch";
import { useId, useState } from "react";

import { ZonedDateTimeField } from "@/components/admin/news/utc-field";
import { QualityTag } from "@/components/items/item-image";
import { CatalogPick, fromDef } from "@/components/items/picker/catalog-pick";
import { ColouredText } from "@/components/name-tags/coloured-text";
import { useFormErrors } from "@/hooks/use-form-errors";
import { useZonedInput } from "@/hooks/use-zoned-input";
import { api } from "@/lib/api-client";
import { toViewerInput } from "@/lib/utc";

import { houseDraftBody, houseDraftErrors } from "./house-auction-draft";

const LENGTHS = [
	{ label: "1 day", ms: DAY_MS },
	{ label: "3 days", ms: 3 * DAY_MS },
	{ label: "1 week", ms: 7 * DAY_MS },
];

async function searchCatalog(q: string) {
	const { items } = await api.get<{ items: ItemDef[] }>(
		"/api/inventory/admin/catalog",
		{ q }
	);
	return items;
}

/** `ms` after the moment `from`, as a date field on the clock of `zone`. */
const inputAfter = (from: number, ms: number, zone: string) =>
	Number.isFinite(from) ? toViewerInput(new Date(from + ms), zone) : "";

/**
 * Put up an auction of Titan (#244): an item of the catalogue, the starting
 * bid, and when it starts and ends. Mount it anew for the next one.
 */
export function HouseAuctionForm({
	busy,
	onCreate,
}: {
	busy: boolean;
	onCreate: (body: CreateHouseAuctionBody) => void;
}) {
	const id = useId();
	const ids = {
		endsAt: `${id}-ends`,
		itemId: `${id}-item`,
		now: `${id}-now`,
		startPrice: `${id}-price`,
		startsAt: `${id}-starts`,
	};
	const [item, setItem] = useState<ItemDef | null>(null);
	const [startPrice, setStartPrice] = useState("1.00");
	const [startNow, setStartNow] = useState(true);
	const start = useZonedInput();
	const end = useZonedInput();
	const form = useFormErrors();
	const draft = {
		endsAt: end.iso,
		itemId: item?.itemId ?? null,
		startPrice,
		startsAt: startNow ? ("now" as const) : start.iso,
	};
	const send = () => {
		const body = houseDraftBody(draft);
		if (body) {
			onCreate(body);
		}
	};
	const checks = () => {
		const errors = houseDraftErrors(draft, Date.now());
		return {
			[ids.endsAt]: errors.endsAt,
			[ids.itemId]: errors.itemId,
			[ids.startPrice]: errors.startPrice,
			[ids.startsAt]: errors.startsAt,
		};
	};
	const from = () => (startNow ? Date.now() : Date.parse(start.iso ?? ""));

	return (
		<form
			className="grid gap-4"
			noValidate
			onSubmit={form.onSubmit(send, checks)}
		>
			<div className="space-y-1.5">
				<CatalogPick
					description="Search the catalogue by name. The winner gets a new copy."
					id={ids.itemId}
					label="Item"
					minSearch={3}
					onPick={(picked) => {
						setItem(picked);
						form.clear(ids.itemId);
					}}
					queryKey={(q) => ["inventory", "admin-catalog", q]}
					search={searchCatalog}
					summary={
						item ? (
							<span className="inline-flex flex-wrap items-center gap-x-2 text-sm">
								<ColouredText text={shownName(item)} />
								<QualityTag quality={item.quality} />
							</span>
						) : null
					}
					title="Item to auction"
					toItem={fromDef}
					value={item}
				/>
				{form.error(ids.itemId)}
			</div>
			<Field className="sm:max-w-xs">
				<FieldLabel htmlFor={ids.startPrice}>Starting bid ($)</FieldLabel>
				<Input
					autoComplete="off"
					id={ids.startPrice}
					inputMode="decimal"
					onChange={(e) => {
						setStartPrice(e.target.value);
						form.clear(ids.startPrice);
					}}
					value={startPrice}
					{...form.invalid(ids.startPrice)}
				/>
				{form.error(ids.startPrice) ?? (
					<FieldDescription>In credits, from 0.01.</FieldDescription>
				)}
			</Field>
			<div className="flex min-h-10 items-center gap-3">
				<Switch
					checked={startNow}
					id={ids.now}
					onCheckedChange={(checked) => {
						setStartNow(checked);
						form.clear(ids.startsAt);
						form.clear(ids.endsAt);
					}}
				/>
				<Label htmlFor={ids.now}>Start right away</Label>
			</div>
			<div className="grid gap-4 sm:grid-cols-2">
				{startNow ? null : (
					<ZonedDateTimeField
						error={form.error(ids.startsAt)}
						id={ids.startsAt}
						invalid={form.invalid(ids.startsAt)}
						label="Starts"
						onChange={(value) => {
							start.onChange(value);
							form.clear(ids.startsAt);
						}}
						quick={LENGTHS.map(({ label, ms }) => ({
							hint: `Start in ${label}`,
							label: `In ${label}`,
							value: () => inputAfter(Date.now(), ms, start.zone),
						}))}
						value={start.value}
						zone={start.zone}
					/>
				)}
				<ZonedDateTimeField
					error={form.error(ids.endsAt)}
					id={ids.endsAt}
					invalid={form.invalid(ids.endsAt)}
					label="Ends"
					onChange={(value) => {
						end.onChange(value);
						form.clear(ids.endsAt);
					}}
					quick={LENGTHS.map(({ label, ms }) => ({
						hint: `End ${label} after the start`,
						label,
						value: () => inputAfter(from(), ms, end.zone),
					}))}
					value={end.value}
					zone={end.zone}
				/>
			</div>
			<p className="text-muted-foreground text-sm">
				A bid in the last 5 minutes sets the clock back to 5:00. You cannot bid
				on an auction you put up.
			</p>
			<Button busy={busy} className="justify-self-start" type="submit">
				Put up for auction
			</Button>
		</form>
	);
}
