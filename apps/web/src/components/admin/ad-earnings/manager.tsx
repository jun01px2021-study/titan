"use client";

import {
	AD_EARNINGS_DAYS,
	AD_SOURCES,
	type AdEarnings,
	type AdFigure,
	type AdFigureInput,
} from "@hype/contracts/ad-earnings";
import {
	keepPreviousData,
	useMutation,
	useQuery,
	useQueryClient,
} from "@tanstack/react-query";
import { useState } from "react";

import { QueryState } from "@/components/site/query-state";
import { api } from "@/lib/api-client";
import { errorMessage } from "@/lib/error-message";
import { toast } from "@/lib/toast";

import { FilterBar, FilterChips } from "../kit/controls";
import { useUrlFilters } from "../kit/use-url-filters";
import { Section, TableSkeleton } from "../shared";
import { SimpleSelect } from "../simple-select";
import { AdFigureForm } from "./form";
import { Bookings, FigureSection } from "./records";
import { EarningsSummary } from "./summary";
import { filterRows, SOURCE_LABELS } from "./totals";

const KEY = ["admin", "ad-earnings"] as const;
const PATH = "/api/admin/ad-earnings";

const FILTERS = {
	days: String(AD_EARNINGS_DAYS[0]),
	place: "all",
	source: "all",
	view: "day",
};

const DAYS = AD_EARNINGS_DAYS.map((days) => ({
	label: `${days} days`,
	value: String(days),
}));
const VIEWS = [
	{ label: "Per day", value: "day" },
	{ label: "Whole period", value: "period" },
];
const SOURCES = [
	{ label: "All sources", value: "all" },
	...AD_SOURCES.map((value) => ({
		label: SOURCE_LABELS[value],
		value: value as string,
	})),
];

/** The value from the address, or the default when it is not a choice. */
const choiceOf = (
	options: readonly { value: string }[],
	value: string,
	fallback: string
) => (options.some((option) => option.value === value) ? value : fallback);

/** /admin/commerce/ad-earnings: the numbers, the bookings and the form. */
export function AdEarningsManager() {
	const queryClient = useQueryClient();
	const [filters, setFilters] = useUrlFilters(FILTERS);
	/** The figure in the form, "new" for an empty one, null while it is shut. */
	const [open, setOpen] = useState<AdFigure | "new" | null>(null);
	const days = choiceOf(DAYS, filters.days, FILTERS.days);
	const query = useQuery({
		placeholderData: keepPreviousData,
		queryFn: () => api.get<AdEarnings>(PATH, { days }),
		queryKey: [...KEY, days],
	});
	const refresh = () => queryClient.invalidateQueries({ queryKey: KEY });
	const failed = (error: unknown) => {
		toast.error(errorMessage(error));
		refresh();
	};
	const save = useMutation({
		mutationFn: (input: AdFigureInput) =>
			api.put<AdFigure>(`${PATH}/figures`, input),
		onError: failed,
		onSuccess: () => {
			setOpen(null);
			toast.success("Saved.");
			refresh();
		},
	});
	const remove = useMutation({
		mutationFn: (id: string) => api.delete<AdFigure>(`${PATH}/figures/${id}`),
		onError: failed,
		onSuccess: (_answer, id) => {
			toast.success("Removed.");
			queryClient.setQueriesData<AdEarnings>(
				{ queryKey: KEY },
				(earnings) =>
					earnings && {
						...earnings,
						figures: earnings.figures.filter((figure) => figure.id !== id),
					}
			);
			refresh();
		},
	});
	const { data } = query;
	const names = new Map(data?.places.map(({ id, name }) => [id, name]));
	const placeName = (id: string) => names.get(id) ?? "Removed server";
	const places = [
		{ label: "All places", value: "all" },
		...(data?.places ?? []).map(({ id, name }) => ({ label: name, value: id })),
	];
	const place = choiceOf(places, filters.place, FILTERS.place);
	const source = choiceOf(SOURCES, filters.source, FILTERS.source);
	const editing = open === "new" || open === null ? undefined : open;
	return (
		<div className="space-y-8">
			<div className="space-y-5">
				<FilterBar>
					<FilterChips
						label="Time range"
						onChange={(value) => setFilters({ days: value })}
						options={DAYS}
						value={days}
					/>
					<FilterChips
						label="Lines"
						onChange={(view) => setFilters({ view })}
						options={VIEWS}
						value={choiceOf(VIEWS, filters.view, FILTERS.view)}
					/>
					<SimpleSelect
						aria-label="Source"
						onChange={(value) => setFilters({ source: value })}
						options={SOURCES}
						value={source}
					/>
					<SimpleSelect
						aria-label="Place"
						onChange={(value) => setFilters({ place: value })}
						options={places}
						value={place}
					/>
				</FilterBar>
				<QueryState
					empty={null}
					error={data ? undefined : query.error}
					errorTitle="Couldn't load the ad earnings"
					isEmpty={!data}
					loading={query.isPending}
					onRetry={query.refetch}
					skeleton={<TableSkeleton />}
				>
					{data ? (
						<EarningsSummary
							data={data}
							place={place}
							placeName={placeName}
							source={source}
							whole={filters.view === "period"}
						/>
					) : null}
				</QueryState>
			</div>
			{data && data.bookings.length > 0 ? (
				<Section
					description="Every sponsor line that ran in these days, on every server. The price is text, so it is in no total: add what was paid as a figure."
					title="Sponsor line bookings"
				>
					<Bookings bookings={data.bookings} />
				</Section>
			) : null}
			{data ? (
				<FigureSection
					busy={remove.isPending}
					figures={filterRows(data.figures, { place, source })}
					onAdd={() => setOpen("new")}
					onEdit={setOpen}
					onRemove={(id) => remove.mutate(id)}
					placeName={placeName}
				/>
			) : null}
			{open ? (
				<AdFigureForm
					busy={save.isPending}
					figure={editing}
					key={editing?.id ?? "new"}
					onClose={() => setOpen(null)}
					onSave={(input) => save.mutate(input)}
					placeName={placeName}
				/>
			) : null}
		</div>
	);
}
