"use client";

import {
	CONSOLE_KIND_LABELS,
	CONSOLE_KINDS,
	CONSOLE_SEARCH_MAX,
	type ConsoleKind,
} from "@hype/contracts/server-console";
import { ToggleGroup, ToggleGroupItem } from "@hype/ui/components/toggle-group";

import { useSearchText } from "@/components/admin/content/use-search-text";
import { SearchField } from "@/components/admin/kit/controls";

/** The kinds named in text ("chat,kills"), in their own order. */
export const kindsOf = (text: string): ConsoleKind[] => {
	const names = new Set(text.split(","));
	return CONSOLE_KINDS.filter((kind) => names.has(kind));
};

/** Any number of kinds; none picked means every line. */
export function KindToggles({
	kinds,
	label,
	onChange,
}: {
	kinds: readonly ConsoleKind[];
	label: string;
	onChange: (kinds: ConsoleKind[]) => void;
}) {
	return (
		<ToggleGroup
			aria-label={label}
			className="flex-wrap"
			multiple
			onValueChange={(value) => onChange(kindsOf(value.join(",")))}
			size="sm"
			value={[...kinds]}
			variant="outline"
		>
			{CONSOLE_KINDS.map((kind) => (
				<ToggleGroupItem key={kind} value={kind}>
					{CONSOLE_KIND_LABELS[kind]}
				</ToggleGroupItem>
			))}
		</ToggleGroup>
	);
}

export function ConsoleSearch({
	onChange,
	q,
}: {
	onChange: (q: string) => void;
	q: string;
}) {
	const [text, setText] = useSearchText(q, onChange);
	return (
		<SearchField
			label="Search the console"
			onChange={(value) => setText(value.slice(0, CONSOLE_SEARCH_MAX))}
			placeholder="Words in a line, or who sent it"
			value={text}
		/>
	);
}
