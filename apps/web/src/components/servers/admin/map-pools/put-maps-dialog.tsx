"use client";

import {
	type MapPoolCatalog,
	type PoolMap,
	poolEntryKey,
} from "@hype/contracts/staff-map-pools";
import { Button } from "@hype/ui/components/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@hype/ui/components/dialog";
import { Field, FieldLabel } from "@hype/ui/components/field";
import { OptionSelect } from "@hype/ui/components/option-select";
import { useId, useState } from "react";

import { SearchField } from "@/components/admin/kit/controls";
import { useFormErrors } from "@/hooks/use-form-errors";
import { countLabel } from "@/lib/format";

import { PickList } from "./add-maps-dialog";

/** Move or copy maps to another category, with their options and notes. */
export function PutMapsDialog({
	catalog,
	from,
	maps,
	onOpenChange,
	onPut,
	only,
	open,
	targets,
}: {
	catalog: MapPoolCatalog;
	/** The category they are in; null when they have none. */
	from: string | null;
	/** The maps to pick from. */
	maps: readonly PoolMap[];
	onOpenChange: (open: boolean) => void;
	onPut: (keys: string[], group: string, how: "copy" | "move") => void;
	/** Set: this map, without a list to pick from. */
	only: PoolMap | null;
	open: boolean;
	/** The names of the other categories. */
	targets: readonly string[];
}) {
	const targetId = useId();
	const form = useFormErrors();
	const [search, setSearch] = useState("");
	const [group, setGroup] = useState("");
	const [picked, setPicked] = useState<ReadonlySet<string>>(
		() => new Set(only ? [only.map] : [])
	);
	const query = search.trim().toLowerCase();
	const found = maps
		.map(({ map }) => map)
		.filter((map) => map.toLowerCase().includes(query));
	const whole = found.length > 0 && found.every((map) => picked.has(map));
	const pick = (names: readonly string[], on: boolean) =>
		setPicked((old) => {
			const next = new Set(old);
			for (const name of names) {
				if (on) {
					next.add(name);
				} else {
					next.delete(name);
				}
			}
			return next;
		});
	const put = (how: "copy" | "move") => {
		onPut(
			maps.filter(({ map }) => picked.has(map)).map(poolEntryKey),
			group,
			how
		);
		onOpenChange(false);
	};
	const check = () => ({
		[targetId]: group ? null : "Choose a category.",
	});
	const count = only ? "" : ` ${countLabel(picked.size, "map")}`;
	return (
		<Dialog onOpenChange={onOpenChange} open={open}>
			<DialogContent className="sm:max-w-lg">
				<form
					className="min-w-0 space-y-4"
					noValidate
					onSubmit={form.onSubmit(() => put("move"), check)}
				>
					<DialogHeader>
						<DialogTitle className="break-words pr-8">
							Move or copy {only ? only.map : "maps"}
						</DialogTitle>
						<DialogDescription>
							{from === null ? "" : `From ${from}. `}Options and notes go with a
							map. A map that is in the other category already stays where it
							is.
						</DialogDescription>
					</DialogHeader>
					{only ? null : (
						<div className="space-y-2">
							<SearchField
								label="Search maps"
								onChange={setSearch}
								placeholder="Search maps"
								value={search}
							/>
							<PickList
								catalog={catalog}
								empty="No map found."
								label="Maps to move or copy"
								names={found}
								onPick={(map, on) => pick([map], on)}
								picked={picked}
							/>
							<Button
								disabled={found.length === 0}
								onClick={() => pick(found, !whole)}
								size="sm"
								type="button"
								variant="outline"
							>
								{whole ? "Clear" : "Tick"} all {found.length}
							</Button>
						</div>
					)}
					<Field>
						<FieldLabel htmlFor={targetId}>To the category</FieldLabel>
						<OptionSelect
							id={targetId}
							onValueChange={(value: string) => {
								setGroup(value);
								form.clear(targetId);
							}}
							options={targets.map((name) => ({ label: name, value: name }))}
							placeholder="Choose a category"
							value={group}
							{...form.invalid(targetId)}
						/>
						{form.error(targetId)}
					</Field>
					<DialogFooter>
						<Button
							disabled={picked.size === 0}
							onClick={(e) => {
								const parent = e.currentTarget.form;
								if (parent && form.check(parent, check())) {
									put("copy");
								}
							}}
							type="button"
							variant="outline"
						>
							Copy{count}
						</Button>
						<Button disabled={picked.size === 0} type="submit">
							Move{count}
						</Button>
					</DialogFooter>
				</form>
			</DialogContent>
		</Dialog>
	);
}
