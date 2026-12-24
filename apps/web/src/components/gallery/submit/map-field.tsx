"use client";

import type { MapList } from "@hype/contracts/maps";
import { Button } from "@hype/ui/components/button";
import { Field, FieldLabel } from "@hype/ui/components/field";
import { Input } from "@hype/ui/components/input";
import { useQuery } from "@tanstack/react-query";
import { XIcon } from "lucide-react";
import { useId, useState } from "react";

import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { api } from "@/lib/api-client";
import { isSubmitEnter } from "@/lib/keys";

const SUGGESTIONS = 5;

/**
 * The maps found, each version on its own (a picture can be of an old one),
 * those with the typed text in their name first.
 */
function suggestions(maps: MapList["items"], q: string) {
	const rows = maps.flatMap((map) => {
		const names = (map.versions ?? []).map(({ name }) => name);
		return (names.length > 0 ? names : [map.name]).map((name) => ({
			name,
			title: map.title,
		}));
	});
	const typed = q.toLowerCase();
	const isTyped = ({ name }: { name: string }) =>
		name.toLowerCase().includes(typed);
	return [
		...rows.filter(isTyped),
		...rows.filter((row) => !isTyped(row)),
	].slice(0, SUGGESTIONS);
}

/**
 * The map of a screenshot, picked from the map library: type a part of its
 * name, then choose one. Only a map of the list can be picked, so the wall
 * never names a map that does not exist.
 */
export function MapField({
	onChange,
	optional = true,
	value,
}: {
	onChange: (map: string | null) => void;
	optional?: boolean;
	/** BSP name of the chosen map. */
	value: string | null;
}) {
	const id = useId();
	const [text, setText] = useState("");
	const q = useDebouncedValue(text.trim(), 250);
	const { data, isError, isFetching } = useQuery({
		enabled: q.length > 1 && !value,
		queryFn: () => api.get<MapList>("/api/maps", { limit: SUGGESTIONS, q }),
		queryKey: ["maps", "suggest", q],
		staleTime: 300_000,
	});
	const found = q.length > 1 ? suggestions(data?.items ?? [], q) : [];
	return (
		<Field>
			<FieldLabel className="justify-between" htmlFor={id}>
				Map
				{optional ? (
					<span className="font-normal text-muted-foreground text-xs">
						optional
					</span>
				) : null}
			</FieldLabel>
			{value ? (
				<div className="flex h-9 items-center justify-between gap-2 rounded-lg bg-tint pr-1 pl-3">
					<span className="truncate text-sm" id={id}>
						{value}
					</span>
					<Button
						aria-label={`Remove the map ${value}`}
						onClick={() => onChange(null)}
						size="icon-sm"
						type="button"
						variant="ghost"
					>
						<XIcon />
					</Button>
				</div>
			) : (
				<Input
					autoComplete="off"
					id={id}
					maxLength={60}
					onChange={(event) => setText(event.target.value)}
					onKeyDown={(event) => {
						if (isSubmitEnter(event)) {
							// Enter picks the first map; it does not send the form.
							event.preventDefault();
							const [first] = found;
							if (first) {
								onChange(first.name);
								setText("");
							}
						}
					}}
					placeholder="Type a map name"
					value={text}
				/>
			)}
			{found.length > 0 && !value ? (
				<ul aria-label="Maps" className="space-y-0.5">
					{found.map((map) => (
						<li key={map.name}>
							<button
								className="flex w-full items-baseline justify-between gap-3 rounded-lg px-3 py-1.5 text-left text-sm outline-none transition-colors hover:bg-tint-strong focus-visible:ring-2 focus-visible:ring-ring"
								onClick={() => {
									onChange(map.name);
									setText("");
								}}
								type="button"
							>
								<span className="truncate font-medium">{map.title}</span>
								<span className="truncate text-muted-foreground text-xs">
									{map.name}
								</span>
							</button>
						</li>
					))}
				</ul>
			) : null}
			{!value && q.length > 1 && !isFetching && found.length === 0 ? (
				<p className="text-muted-foreground text-xs" role="status">
					{isError
						? "The maps could not be loaded. You can send it without one."
						: "No map of that name. You can send it without one."}
				</p>
			) : null}
		</Field>
	);
}
