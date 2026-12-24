"use client";

import {
	PLAYER_ALERT_HINT,
	playerAlertNumber,
} from "@hype/contracts/servers-limits";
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

const ID = "cfg-playerAlertAbove";

/** The player count alert of every server without a number of its own (#409). */
export function PlayerAlertForm({
	above,
	queryKey,
}: {
	above: number;
	queryKey: readonly string[];
}) {
	const queryClient = useQueryClient();
	const errors = useFormErrors();
	const [typed, setTyped] = useState<string | null>(null);
	const text = typed ?? String(above);
	const save = useMutation({
		mutationFn: () =>
			api.put("/api/servers/admin/config", {
				playerAlertAbove: playerAlertNumber(text),
			}),
		onError: (e) => toast.error(errorMessage(e, "Couldn't save")),
		onSuccess: async () => {
			await queryClient.invalidateQueries({ queryKey });
			setTyped(null);
			toast.success("Saved");
		},
	});
	return (
		<Card className="max-w-2xl">
			<CardContent>
				<form
					noValidate
					onSubmit={errors.onSubmit(
						() => save.mutate(),
						() => ({
							[ID]: playerAlertNumber(text) === null && PLAYER_ALERT_HINT,
						})
					)}
				>
					<FieldSet>
						<FieldLegend>Player count alert</FieldLegend>
						<FieldDescription>
							Staff get one Discord message in the tickets channel when a server
							goes over this many players. The next one comes only after the
							server dropped below the number.
						</FieldDescription>
						<FieldGroup>
							<Field>
								<FieldLabel htmlFor={ID}>More players than</FieldLabel>
								<Input
									id={ID}
									inputMode="numeric"
									onChange={(e) => {
										errors.clear(ID);
										setTyped(e.target.value);
									}}
									value={text}
									{...errors.invalid(ID)}
								/>
								{errors.error(ID)}
								<FieldDescription>
									0 turns it off. A server can have its own number: Game
									servers, Edit.
								</FieldDescription>
							</Field>
							<Button
								busy={save.isPending}
								disabled={typed === null}
								type="submit"
							>
								Save player count alert
							</Button>
						</FieldGroup>
					</FieldSet>
				</form>
			</CardContent>
		</Card>
	);
}
