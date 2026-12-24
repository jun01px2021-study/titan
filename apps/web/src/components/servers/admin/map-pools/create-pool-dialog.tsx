"use client";

import {
	type MapPool,
	POOL_MAPS_MAX,
	POOL_NAME_MAX,
	type PoolType,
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

import { readUmc } from "./multimod-draft";
import { addEntries } from "./pool-draft";
import { PoolKindField } from "./pool-kind-field";
import { POOLS_API, poolHref, useKeepPool } from "./pool-queries";
import { RotationField } from "./rotation-field";
import { UmcImportField } from "./umc-import-field";

const NAME_ID = "pool-name";
const MAPS_ID = "pool-rotation";

/** A new pool: empty, or filled from the file a server has now. */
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
	const [type, setType] = useState<PoolType>("rotation");
	const parsed = useMemo(() => parseRotation(text), [text]);
	const umc = useMemo(() => readUmc(text), [text]);
	const mapsProblem = () => {
		if (type === "multimod") {
			return text.trim() && umc.categories.length === 0
				? "Clear the text, or paste a umc_mapcycle.txt."
				: umc.problem;
		}
		return parsed.entries.length > POOL_MAPS_MAX
			? `A pool holds ${POOL_MAPS_MAX} maps at most.`
			: null;
	};
	const onText = (value: string) => {
		setText(value);
		form.clear(MAPS_ID);
	};
	const create = useMutation({
		mutationFn: () =>
			api.post<MapPool>(POOLS_API, {
				name: name.trim(),
				...(type === "multimod"
					? { categories: umc.categories, maps: umc.maps, type }
					: { maps: addEntries([], parsed.entries) }),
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
							[MAPS_ID]: mapsProblem(),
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
					<PoolKindField
						onChange={(next) => {
							setType(next);
							form.clear(MAPS_ID);
						}}
						value={type}
					/>
					{type === "multimod" ? (
						<UmcImportField
							id={MAPS_ID}
							label="umc_mapcycle.txt (optional)"
							onChange={onText}
							read={umc}
							value={text}
						/>
					) : (
						<RotationField
							hint="Paste a server's mapcycle.txt to start with the rotation it has now."
							id={MAPS_ID}
							label="Maps, one per line (optional)"
							onChange={onText}
							parsed={parsed}
							value={text}
						/>
					)}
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
