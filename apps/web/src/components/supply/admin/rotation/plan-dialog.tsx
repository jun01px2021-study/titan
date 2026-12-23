"use client";

import {
	SUPPLY_DROP_LIMITS,
	type SupplyDropAdmin,
	type SupplyDropItemRef,
	type SupplyDropPlanInput,
} from "@hype/contracts/supply-drop";
import { Button } from "@hype/ui/components/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@hype/ui/components/dialog";
import { Label } from "@hype/ui/components/label";
import { OptionSelect } from "@hype/ui/components/option-select";
import { XIcon } from "lucide-react";
import { useId, useState } from "react";
import { api } from "@/lib/api-client";

import { itemName } from "./item-thumb";
import { PlanSearch } from "./plan-search";
import { dateLabel, longDayLabel, planOf } from "./rotation-format";
import { ROTATION_API, useRotationWrite } from "./use-rotation";

const MAX = SUPPLY_DROP_LIMITS.planItems;

function Chosen({
	title,
	items,
	empty,
	onRemove,
}: {
	title: string;
	items: SupplyDropItemRef[];
	empty: string;
	onRemove: (id: string) => void;
}) {
	return (
		<div className="space-y-1.5">
			<p className="font-medium text-sm">
				{title}{" "}
				<span className="font-normal text-muted-foreground tabular-nums">
					{items.length} of {MAX}
				</span>
			</p>
			{items.length === 0 ? (
				<p className="text-muted-foreground text-xs">{empty}</p>
			) : (
				<ul className="flex flex-wrap gap-1.5">
					{items.map((item) => (
						<li
							className="inline-flex max-w-full items-center gap-1 rounded-full bg-tint py-0.5 pr-0.5 pl-3 text-sm"
							key={item.id}
						>
							<span className="truncate">{itemName(item)}</span>
							<Button
								aria-label={`Remove ${itemName(item)}`}
								className="rounded-full"
								onClick={() => onRemove(item.id)}
								size="icon-xs"
								type="button"
								variant="ghost"
							>
								<XIcon />
							</Button>
						</li>
					))}
				</ul>
			)}
		</div>
	);
}

/**
 * Pins and skips of one day: a pinned item is in that day's rotation (if it
 * still can be), a skipped one is not. Saving both lists empty clears the day.
 */
export function PlanDialog({
	view,
	days,
	initialDay,
	onClose,
}: {
	view: SupplyDropAdmin;
	/** Days that can still be planned. */
	days: string[];
	initialDay: string;
	onClose: () => void;
}) {
	const dayId = useId();
	const [day, setDay] = useState(initialDay);
	const [pins, setPins] = useState(() => planOf(view.plans, initialDay).pins);
	const [skips, setSkips] = useState(
		() => planOf(view.plans, initialDay).skips
	);
	const planned = new Set(view.plans.map((p) => p.day));
	const empty = pins.length + skips.length === 0;
	const save = useRotationWrite(
		(input: SupplyDropPlanInput) =>
			api.put<SupplyDropAdmin>(`${ROTATION_API}/plans/${day}`, input),
		(input) =>
			input.pins.length + input.skips.length === 0
				? `Plan of ${dateLabel(day)} cleared`
				: `Plan of ${dateLabel(day)} saved`
	);
	const chooseDay = (next: string) => {
		const plan = planOf(view.plans, next);
		setDay(next);
		setPins(plan.pins);
		setSkips(plan.skips);
	};
	const without = (list: SupplyDropItemRef[], id: string) =>
		list.filter((i) => i.id !== id);
	return (
		<Dialog
			onOpenChange={(open) => {
				if (!open) {
					onClose();
				}
			}}
			open
		>
			<DialogContent className="sm:max-w-lg">
				<form
					className="space-y-4"
					onSubmit={(e) => {
						e.preventDefault();
						save.mutate(
							{ pins: pins.map((i) => i.id), skips: skips.map((i) => i.id) },
							{ onSuccess: onClose }
						);
					}}
				>
					<DialogHeader>
						<DialogTitle>Plan a day of the rotation</DialogTitle>
						<DialogDescription>
							Pinned items are in that day's rotation if they can still be
							picked; skipped items are not. Up to {MAX} of each.
						</DialogDescription>
					</DialogHeader>
					<div className="space-y-1">
						<Label htmlFor={dayId}>Day (UTC)</Label>
						<OptionSelect
							id={dayId}
							onValueChange={chooseDay}
							options={days.map((d) => ({
								label: `${longDayLabel(d, view.today)}${planned.has(d) ? " (planned)" : ""}`,
								value: d,
							}))}
							value={day}
						/>
					</div>
					<Chosen
						empty="Nothing pinned: the rotation picks at random."
						items={pins}
						onRemove={(id) => setPins(without(pins, id))}
						title="Pinned"
					/>
					<Chosen
						empty="Nothing skipped."
						items={skips}
						onRemove={(id) => setSkips(without(skips, id))}
						title="Skipped"
					/>
					<PlanSearch
						chosen={new Set([...pins, ...skips].map((i) => i.id))}
						onPin={(item) => setPins([...pins, item])}
						onSkip={(item) => setSkips([...skips, item])}
						pinsFull={pins.length >= MAX}
						settings={view.settings}
						skipsFull={skips.length >= MAX}
					/>
					<DialogFooter>
						<Button onClick={onClose} type="button" variant="outline">
							Cancel
						</Button>
						<Button
							busy={save.isPending}
							disabled={empty && !planned.has(day)}
							type="submit"
						>
							{empty ? "Clear the day" : "Save the day"}
						</Button>
					</DialogFooter>
				</form>
			</DialogContent>
		</Dialog>
	);
}
