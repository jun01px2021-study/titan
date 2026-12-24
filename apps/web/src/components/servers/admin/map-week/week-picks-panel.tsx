"use client";

import {
	MAP_WEEK_CHECK_MINUTES,
	type MapWeekChoice,
	mapWeeksToPick,
	type StaffMapWeek,
} from "@hype/contracts/staff-map-week";
import { Button } from "@hype/ui/components/button";
import { Field, FieldDescription, FieldLabel } from "@hype/ui/components/field";
import { Input } from "@hype/ui/components/input";
import { useQuery } from "@tanstack/react-query";
import { CalendarHeartIcon } from "lucide-react";
import { useState } from "react";

import { StatusPill } from "@/components/admin/kit/status-pill";
import { Panel, PanelTitle } from "@/components/admin/kit/surface";
import { SimpleSelect } from "@/components/admin/simple-select";
import { useFormErrors } from "@/hooks/use-form-errors";

import { poolCatalogQuery } from "../map-pools/pool-queries";
import { useMapWeekChange } from "./map-week-queries";
import { weekLabel } from "./week-label";

const MAP_FIELD = "map-week-map";
const WEEK_FIELD = "map-week-week";
const NAMES = "map-week-names";

/** "This week, 21 Dec to 27 Dec" */
const weekName = (week: string, current: string) =>
	week === current ? `This week, ${weekLabel(week)}` : weekLabel(week);

function ChoiceRow({
	canEdit,
	choice,
	current,
}: {
	canEdit: boolean;
	choice: MapWeekChoice;
	current: string;
}) {
	const change = useMapWeekChange();
	const staff = choice.by === "staff";
	return (
		<li className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg bg-tint px-3 py-2.5">
			<div className="min-w-0 flex-1 basis-48">
				<p className="break-all font-semibold">{choice.map}</p>
				<p className="text-muted-foreground text-sm">
					{weekName(choice.week, current)}
				</p>
			</div>
			<StatusPill tone={staff ? "accent" : "neutral"}>
				{staff ? "Picked by staff" : "Picked by itself"}
			</StatusPill>
			{canEdit && staff ? (
				<Button
					busy={change.isPending}
					onClick={() =>
						change.mutate({
							body: { map: null },
							done:
								choice.week === current
									? "The list picked a map for this week"
									: "The list picks the map of that week",
							path: `weeks/${choice.week}`,
						})
					}
					size="sm"
					variant="outline"
				>
					Let the list pick
				</Button>
			) : null}
		</li>
	);
}

function PickForm({ current }: { current: string }) {
	const [map, setMap] = useState("");
	const [week, setWeek] = useState(current);
	const library = useQuery(poolCatalogQuery).data?.library ?? [];
	const form = useFormErrors();
	const change = useMapWeekChange(() => setMap(""));
	const name = map.trim();
	return (
		<form
			className="grid items-start gap-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]"
			noValidate
			onSubmit={form.onSubmit(
				() =>
					change.mutate({
						body: { map: name },
						done: `${name} is the map of the week of ${weekLabel(week)}`,
						path: `weeks/${week}`,
					}),
				() => ({ [MAP_FIELD]: name ? null : "Type the map's name." })
			)}
		>
			<Field>
				<FieldLabel htmlFor={WEEK_FIELD}>Week</FieldLabel>
				<SimpleSelect
					className="w-full"
					id={WEEK_FIELD}
					onChange={setWeek}
					options={mapWeeksToPick(new Date(`${current}T00:00:00Z`)).map(
						(value) => ({ label: weekName(value, current), value })
					)}
					value={week}
				/>
			</Field>
			<Field>
				<FieldLabel htmlFor={MAP_FIELD}>Map</FieldLabel>
				<Input
					autoComplete="off"
					id={MAP_FIELD}
					list={NAMES}
					onChange={(event) => {
						setMap(event.target.value);
						form.clear(MAP_FIELD);
					}}
					placeholder="koth_harvest_final"
					spellCheck={false}
					value={map}
					{...form.invalid(MAP_FIELD)}
				/>
				<datalist id={NAMES}>
					{library.map((value) => (
						<option key={value} value={value} />
					))}
				</datalist>
				{form.error(MAP_FIELD)}
				<FieldDescription>A map from the map library.</FieldDescription>
			</Field>
			<Button busy={change.isPending} className="sm:mt-7" type="submit">
				Set the map
			</Button>
		</form>
	);
}

/** This week's map, the ones picked for coming weeks, and the form to pick. */
export function WeekPicksPanel({
	canEdit,
	data,
}: {
	canEdit: boolean;
	data: StaffMapWeek;
}) {
	const { choices, week } = data;
	return (
		<Panel aria-label="Map of a week" className="space-y-4">
			<PanelTitle
				hint="Your pick wins over the list. Without one, the week takes the next map of the list and keeps it until Monday."
				icon={CalendarHeartIcon}
				title="The maps"
			/>
			{choices.some((choice) => choice.week === week) ? null : (
				<p className="text-muted-foreground text-sm">
					This week has no map yet. One is picked within{" "}
					{MAP_WEEK_CHECK_MINUTES} minutes if a map fits.
				</p>
			)}
			{choices.length > 0 ? (
				<ul className="space-y-2">
					{choices.map((choice) => (
						<ChoiceRow
							canEdit={canEdit}
							choice={choice}
							current={week}
							key={choice.week}
						/>
					))}
				</ul>
			) : null}
			{canEdit ? <PickForm current={week} key={week} /> : null}
		</Panel>
	);
}
