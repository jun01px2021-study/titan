"use client";

import type { MapMode, MapModeCount } from "@hype/contracts/maps";
import { MAP_SEARCH_MAX } from "@hype/contracts/maps-limits";
import {
	InputGroup,
	InputGroupAddon,
	InputGroupButton,
	InputGroupInput,
} from "@hype/ui/components/input-group";
import { OptionSelect } from "@hype/ui/components/option-select";
import { cn } from "@hype/ui/lib/utils";
import { SearchIcon, XIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { Num } from "@/components/core/num";
import { PhoneFilters } from "@/components/site/phone-filters";
import { RememberedReset } from "@/components/site/remembered-list";
import { countLabel } from "@/lib/format";

import { MODE_LABEL } from "../mode-meta";
import { chipModes, countAll } from "./filters";
import { type MapListState, SORT_LABEL, SORT_OPTIONS } from "./url-state";

/** How the toolbar asks for a new URL state. */
export type ListNavigate = (
	patch: Partial<MapListState>,
	options?: { replace?: boolean }
) => void;

const SEARCH_DELAY_MS = 350;

/**
 * Search box: the list follows as you type (after a short pause) and on
 * Enter. Keeps the typed text when the URL catches up, and takes the URL's
 * text when it changes from outside (Clear filters, Back).
 */
function SearchBox({ q, navigate }: { q: string; navigate: ListNavigate }) {
	const [text, setText] = useState(q);
	const sent = useRef(q);

	useEffect(() => {
		if (q !== sent.current) {
			sent.current = q;
			setText(q);
		}
	}, [q]);

	useEffect(() => {
		const next = text.trim();
		if (next === sent.current) {
			return;
		}
		const timer = setTimeout(() => {
			sent.current = next;
			navigate({ q: next }, { replace: true });
		}, SEARCH_DELAY_MS);
		return () => clearTimeout(timer);
	}, [text, navigate]);

	const submit = (value: string) => {
		const next = value.trim();
		sent.current = next;
		navigate({ q: next }, { replace: true });
	};

	return (
		<search className="min-w-0 flex-1 sm:max-w-md">
			<form
				onSubmit={(event) => {
					event.preventDefault();
					submit(text);
				}}
			>
				<label className="sr-only" htmlFor="map-search">
					Search maps
				</label>
				<InputGroup className="h-9">
					<InputGroupAddon>
						<SearchIcon aria-hidden="true" />
					</InputGroupAddon>
					<InputGroupInput
						autoComplete="off"
						enterKeyHint="search"
						id="map-search"
						maxLength={MAP_SEARCH_MAX}
						onChange={(event) => setText(event.target.value)}
						placeholder="Search by name or creator"
						spellCheck={false}
						value={text}
					/>
					{text ? (
						<InputGroupAddon align="inline-end">
							<InputGroupButton
								aria-label="Clear search"
								onClick={() => {
									setText("");
									submit("");
								}}
								size="icon-xs"
							>
								<XIcon />
							</InputGroupButton>
						</InputGroupAddon>
					) : null}
				</InputGroup>
			</form>
		</search>
	);
}

function ModeFilterChip({
	active,
	count,
	label,
	onClick,
}: {
	active: boolean;
	count: number;
	label: string;
	onClick: () => void;
}) {
	return (
		<button
			aria-label={`${label}, ${countLabel(count, "map")}`}
			aria-pressed={active}
			className={cn(
				"inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full px-3 font-medium text-sm transition-colors",
				active
					? "bg-brand text-brand-foreground"
					: "bg-muted text-foreground hover:bg-tint-strong"
			)}
			onClick={onClick}
			type="button"
		>
			{label}{" "}
			<span className="tabular-nums opacity-80">
				<Num value={count} />
			</span>
		</button>
	);
}

/**
 * Search and the mode chips, for the rows and the list. Chips list only the
 * modes present (with their counts for the current search), wrapping in place
 * on a computer; on a phone they open from a Filters button in the shared
 * sheet from the bottom. The mode stays in the address.
 */
export function MapToolbar({
	state,
	modes,
	navigate,
}: {
	state: MapListState;
	modes: readonly MapModeCount[];
	navigate: ListNavigate;
}) {
	const chips = chipModes(modes, state.mode);
	const pick = (mode: MapMode | null) => navigate({ mode });
	const hasChips = chips.length > 1 || state.mode !== null;
	const modeChips = (
		<fieldset
			aria-label="Filter by mode"
			className="flex min-w-0 flex-wrap gap-2"
		>
			<ModeFilterChip
				active={state.mode === null}
				count={countAll(modes)}
				label="All modes"
				onClick={() => pick(null)}
			/>
			{chips.map((chip) => (
				<ModeFilterChip
					active={state.mode === chip.mode}
					count={chip.count}
					key={chip.mode}
					label={MODE_LABEL[chip.mode]}
					onClick={() => pick(state.mode === chip.mode ? null : chip.mode)}
				/>
			))}
		</fieldset>
	);
	return (
		<div className="space-y-3">
			<div className="flex items-center gap-2">
				<SearchBox navigate={navigate} q={state.q} />
				{hasChips ? (
					<PhoneFilters
						active={state.mode ? 1 : 0}
						onClear={() => pick(null)}
						showLabel="Show maps"
					>
						{modeChips}
					</PhoneFilters>
				) : null}
			</div>
			{hasChips ? <div className="hidden md:block">{modeChips}</div> : null}
		</div>
	);
}

/** "Sort by" of the full list; a row's "See all" picks its order here. */
export function MapSortSelect({
	sort,
	navigate,
}: {
	sort: MapListState["sort"];
	navigate: ListNavigate;
}) {
	return (
		<div className="flex items-center gap-2 max-sm:w-full">
			<label
				className="shrink-0 text-muted-foreground text-sm"
				htmlFor="map-sort"
			>
				Sort by
			</label>
			<OptionSelect
				className="h-9 w-full min-w-0 sm:w-60"
				id="map-sort"
				onValueChange={(next) =>
					navigate({ sort: next as MapListState["sort"] })
				}
				options={SORT_OPTIONS.map((value) => ({
					label: SORT_LABEL[value],
					value,
				}))}
				value={sort}
			/>
			<RememberedReset />
		</div>
	);
}
