"use client";

import { Button } from "@hype/ui/components/button";
import { Card, CardContent } from "@hype/ui/components/card";
import {
	Field,
	FieldDescription,
	FieldGroup,
	FieldLabel,
	FieldLegend,
	FieldSet,
} from "@hype/ui/components/field";
import { Input } from "@hype/ui/components/input";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useFormErrors } from "@/hooks/use-form-errors";
import { api } from "@/lib/api-client";
import { errorMessage } from "@/lib/error-message";
import { toast } from "@/lib/toast";

/** One whole number of the servers config, with a card and a save button of its own. */
export function ConfigNumberForm({
	about,
	hint,
	label,
	note,
	parse,
	queryKey,
	setting,
	title,
	value,
}: {
	about: string;
	/** Why a typed number was refused. */
	hint: string;
	label: string;
	note: string;
	/** The typed number, or null when it is refused. */
	parse: (raw: string) => number | null;
	queryKey: readonly string[];
	/** Field of the config; the input's id is `cfg-<setting>`. */
	setting: string;
	title: string;
	value: number;
}) {
	const id = `cfg-${setting}`;
	const queryClient = useQueryClient();
	const errors = useFormErrors();
	const [typed, setTyped] = useState<string | null>(null);
	const text = typed ?? String(value);
	const save = useMutation({
		mutationFn: () =>
			api.put("/api/servers/admin/config", { [setting]: parse(text) }),
		onError: (e) => toast.error(errorMessage(e, "Couldn't save")),
		onSuccess: async () => {
			await queryClient.invalidateQueries({ queryKey });
			setTyped(null);
			toast.success("Saved");
		},
	});
	return (
		<Card>
			<CardContent>
				<form
					noValidate
					onSubmit={errors.onSubmit(
						() => save.mutate(),
						() => ({ [id]: parse(text) === null && hint })
					)}
				>
					<FieldSet>
						<FieldLegend>{title}</FieldLegend>
						<FieldDescription>{about}</FieldDescription>
						<FieldGroup>
							<Field>
								<FieldLabel htmlFor={id}>{label}</FieldLabel>
								<Input
									id={id}
									inputMode="numeric"
									onChange={(e) => {
										errors.clear(id);
										setTyped(e.target.value);
									}}
									value={text}
									{...errors.invalid(id)}
								/>
								{errors.error(id)}
								<FieldDescription>{note}</FieldDescription>
							</Field>
							<Button
								busy={save.isPending}
								disabled={typed === null}
								type="submit"
							>
								Save {title.toLowerCase()}
							</Button>
						</FieldGroup>
					</FieldSet>
				</form>
			</CardContent>
		</Card>
	);
}
