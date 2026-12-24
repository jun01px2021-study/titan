"use client";

import {
	CONFIG_MATCHES_MAX,
	CONFIG_NAME_MAX,
	isMapMatch,
	MAP_MATCH_HINT,
	type ServerConfig,
} from "@hype/contracts/staff-server-configs";
import { Button } from "@hype/ui/components/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@hype/ui/components/dialog";
import { Field, FieldDescription, FieldLabel } from "@hype/ui/components/field";
import { Input } from "@hype/ui/components/input";
import { useMutation } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { useFormErrors } from "@/hooks/use-form-errors";
import { api, errorMessage } from "@/lib/api-client";
import { toast } from "@/lib/toast";

import { configHref } from "../server-links";
import { parseMatches } from "./config-draft";
import { CONFIGS_API, useKeepConfig } from "./config-queries";

const NAME_ID = "pack-name";
const MATCHES_ID = "pack-maps";

function matchesProblem(matches: string[]): string | null {
	const bad = matches.find((match) => !isMapMatch(match));
	if (bad !== undefined) {
		return `"${bad}" is not a map. ${MAP_MATCH_HINT}.`;
	}
	return matches.length > CONFIG_MATCHES_MAX
		? `A game mode names ${CONFIG_MATCHES_MAX} maps or prefixes at most.`
		: null;
}

/** A new game mode: a name and the maps it is for. */
export function CreatePackDialog({
	open,
	onOpenChange,
}: {
	open: boolean;
	onOpenChange: (open: boolean) => void;
}) {
	const router = useRouter();
	const keep = useKeepConfig();
	const form = useFormErrors();
	const [name, setName] = useState("");
	const [maps, setMaps] = useState("");
	const create = useMutation({
		mutationFn: () =>
			api.post<ServerConfig>(`${CONFIGS_API}/packs`, {
				matches: parseMatches(maps),
				name: name.trim(),
			}),
		onError: (error) =>
			toast.error(errorMessage(error, "Could not create the game mode")),
		onSuccess: (pack) => {
			keep(pack);
			toast.success(`Created ${pack.name}`);
			onOpenChange(false);
			router.push(configHref(pack.key));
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
							[MATCHES_ID]: matchesProblem(parseMatches(maps)),
							[NAME_ID]: name.trim() ? null : "Give the game mode a name.",
						})
					)}
				>
					<DialogHeader>
						<DialogTitle>New game mode</DialogTitle>
						<DialogDescription>
							Plugins and settings for one kind of map, such as Prop Hunt or
							Freak Fortress. No server uses it until a template does.
						</DialogDescription>
					</DialogHeader>
					<Field>
						<FieldLabel htmlFor={NAME_ID}>Name</FieldLabel>
						<Input
							autoComplete="off"
							id={NAME_ID}
							maxLength={CONFIG_NAME_MAX}
							onChange={(e) => {
								setName(e.target.value);
								form.clear(NAME_ID);
							}}
							placeholder="Prop Hunt"
							value={name}
							{...form.invalid(NAME_ID)}
						/>
						{form.error(NAME_ID)}
					</Field>
					<Field>
						<FieldLabel htmlFor={MATCHES_ID}>Maps of this game mode</FieldLabel>
						<Input
							autoComplete="off"
							className="font-mono"
							id={MATCHES_ID}
							onChange={(e) => {
								setMaps(e.target.value);
								form.clear(MATCHES_ID);
							}}
							placeholder="ph_*, arena_well"
							spellCheck={false}
							value={maps}
							{...form.invalid(MATCHES_ID)}
						/>
						<FieldDescription>
							{MAP_MATCH_HINT}. You can add more later.
						</FieldDescription>
						{form.error(MATCHES_ID)}
					</Field>
					<DialogFooter>
						<Button
							onClick={() => onOpenChange(false)}
							type="button"
							variant="outline"
						>
							Cancel
						</Button>
						<Button busy={create.isPending} type="submit">
							Create game mode
						</Button>
					</DialogFooter>
				</form>
			</DialogContent>
		</Dialog>
	);
}
