"use client";

import {
	type MapPool,
	POOL_MAPS_MAX,
	POOL_NAME_MAX,
	parseRotation,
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
import { Input } from "@hype/ui/components/input";
import { useMutation } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";

import { useFormErrors } from "@/hooks/use-form-errors";
import { api, errorMessage } from "@/lib/api-client";
import { toast } from "@/lib/toast";

import { addEntries } from "./pool-draft";
import { POOLS_API, poolHref, useKeepPool } from "./pool-queries";
import { RotationField } from "./rotation-field";

const NAME_ID = "pool-name";
const MAPS_ID = "pool-rotation";

/** A new pool: empty, or filled from the rotation file a server has now. */
export function CreatePoolDialog({
	open,
	onOpenChange,
}: {
	open: boolean;
	onOpenChange: (open: boolean) => void;
}) {
	const router = useRouter();
	const keep = useKeepPool();
	const form = useFormErrors();
	const [name, setName] = useState("");
	const [text, setText] = useState("");
	const parsed = useMemo(() => parseRotation(text), [text]);
	const create = useMutation({
		mutationFn: () =>
			api.post<MapPool>(POOLS_API, {
				maps: addEntries([], parsed.entries),
				name: name.trim(),
			}),
		onError: (error) =>
			toast.error(errorMessage(error, "Could not create the pool")),
		onSuccess: (pool) => {
			keep(pool);
			toast.success(`Created ${pool.name}`);
			onOpenChange(false);
			router.push(poolHref(pool.id));
		},
	});
	return (
		<Dialog onOpenChange={onOpenChange} open={open}>
			<DialogContent className="sm:max-w-lg">
				<form
					className="space-y-4"
					noValidate
					onSubmit={form.onSubmit(
						() => create.mutate(),
						() => ({
							[MAPS_ID]:
								parsed.entries.length > POOL_MAPS_MAX
									? `A pool holds ${POOL_MAPS_MAX} maps at most.`
									: null,
							[NAME_ID]: name.trim() ? null : "Give the pool a name.",
						})
					)}
				>
					<DialogHeader>
						<DialogTitle>New map pool</DialogTitle>
						<DialogDescription>
							No server plays it until you assign one.
						</DialogDescription>
					</DialogHeader>
					<Field>
						<FieldLabel htmlFor={NAME_ID}>Name</FieldLabel>
						<Input
							autoComplete="off"
							id={NAME_ID}
							maxLength={POOL_NAME_MAX}
							onChange={(e) => {
								setName(e.target.value);
								form.clear(NAME_ID);
							}}
							placeholder="MvM rotation"
							value={name}
							{...form.invalid(NAME_ID)}
						/>
						{form.error(NAME_ID)}
					</Field>
					<RotationField
						hint="Paste a server's mapcycle.txt to start with the rotation it has now."
						id={MAPS_ID}
						label="Maps, one per line (optional)"
						onChange={(value) => {
							setText(value);
							form.clear(MAPS_ID);
						}}
						parsed={parsed}
						value={text}
					/>
					{form.error(MAPS_ID)}
					<DialogFooter>
						<Button
							onClick={() => onOpenChange(false)}
							type="button"
							variant="outline"
						>
							Cancel
						</Button>
						<Button busy={create.isPending} type="submit">
							Create pool
						</Button>
					</DialogFooter>
				</form>
			</DialogContent>
		</Dialog>
	);
}
