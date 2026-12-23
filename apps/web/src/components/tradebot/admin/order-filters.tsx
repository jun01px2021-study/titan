"use client";

import { useSearchText } from "@/components/admin/content/use-search-text";
import {
	FilterBar,
	FilterChips,
	SearchField,
	SortSelect,
} from "@/components/admin/kit/controls";
import {
	IN_PLACE,
	useUrlFilters,
} from "@/components/admin/kit/use-url-filters";
import { SimpleSelect } from "@/components/admin/simple-select";

import {
	LIST_SORTS,
	ORDER_FILTERS,
	oneOf,
	PAYMENT_SOURCES,
	REFUND_FILTERS,
} from "./admin-rules";

// Filters of both tabs live in the address bar, so a filtered view can be
// shared or reloaded. Payment keys start with "p" so the two tabs never share
// a key. Module constants: useUrlFilters wants a stable object.
const ORDER_DEFAULTS = { q: "", sort: "newest", status: "" };
const PAYMENT_DEFAULTS = { pq: "", psort: "newest", refund: "", source: "all" };

/** The orders tab's search, status and order, from the address bar. */
export function useOrdersView() {
	const [raw, set] = useUrlFilters(ORDER_DEFAULTS, IN_PLACE);
	const view = {
		filter: oneOf(ORDER_FILTERS, raw.status),
		q: raw.q,
		sort: oneOf(LIST_SORTS, raw.sort),
	};
	return { set, view };
}

/** The payments tab's search, source, refund flag and order. */
export function usePaymentsView() {
	const [raw, set] = useUrlFilters(PAYMENT_DEFAULTS, IN_PLACE);
	const view = {
		q: raw.pq,
		refund: oneOf(REFUND_FILTERS, raw.refund),
		sort: oneOf(LIST_SORTS, raw.psort),
		source: oneOf(PAYMENT_SOURCES, raw.source),
	};
	return { set, view };
}

/** Search, status chips and order of the orders tab. */
export function OrderFilters({
	onChange,
	view,
}: {
	onChange: (patch: Partial<typeof ORDER_DEFAULTS>) => void;
	view: ReturnType<typeof useOrdersView>["view"];
}) {
	const [text, setText] = useSearchText(view.q, (q) => onChange({ q }));
	return (
		<div className="space-y-2">
			<FilterBar>
				<SearchField
					label="Search orders"
					onChange={setText}
					placeholder="Code, player, SteamID or trade offer id"
					value={text}
				/>
				<SortSelect
					onChange={(sort) => onChange({ sort })}
					options={LIST_SORTS}
					value={view.sort}
				/>
			</FilterBar>
			<FilterChips
				label="Order status"
				onChange={(status) => onChange({ status })}
				options={ORDER_FILTERS}
				value={view.filter}
			/>
		</div>
	);
}

/** Search, source, refund chips and order of the payments tab. */
export function PaymentFilters({
	onChange,
	view,
}: {
	onChange: (patch: Partial<typeof PAYMENT_DEFAULTS>) => void;
	view: ReturnType<typeof usePaymentsView>["view"];
}) {
	const [text, setText] = useSearchText(view.q, (pq) => onChange({ pq }));
	return (
		<div className="space-y-2">
			<FilterBar>
				<SearchField
					label="Search payments"
					onChange={setText}
					placeholder="Player, SteamID or trade offer id"
					value={text}
				/>
				<SimpleSelect
					aria-label="Payment source"
					onChange={(source) => onChange({ source })}
					options={PAYMENT_SOURCES}
					value={view.source}
				/>
				<SortSelect
					onChange={(psort) => onChange({ psort })}
					options={LIST_SORTS}
					value={view.sort}
				/>
			</FilterBar>
			<FilterChips
				label="Refund flag"
				onChange={(refund) => onChange({ refund })}
				options={REFUND_FILTERS}
				value={view.refund}
			/>
		</div>
	);
}
