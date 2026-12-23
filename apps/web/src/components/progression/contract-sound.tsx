"use client";

// A contract's accept voice line (#328): titan-contracts plays it to the
// player who accepts the contract, instead of the generic accept sound.
import type { AdminContractDto } from "@hype/contracts/progression";
import { Button } from "@hype/ui/components/button";
import { Input } from "@hype/ui/components/input";
import { Label } from "@hype/ui/components/label";
import { useMutation } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ApiError, api } from "@/lib/api-client";
import { toast } from "@/lib/toast";

const BASE = "/api/progression/admin";

export function ContractAcceptSound({
	contractId,
	initial,
}: {
	contractId: string;
	initial: string | null;
}) {
	const router = useRouter();
	const [value, setValue] = useState(initial ?? "");
	const [saved, setSaved] = useState(initial ?? "");
	const save = useMutation({
		mutationFn: (acceptSound: string) =>
			api.patch<AdminContractDto>(`${BASE}/contracts/${contractId}`, {
				acceptSound: acceptSound === "" ? null : acceptSound,
			}),
		meta: { silent: true },
		onError: (error) =>
			toast.error(error instanceof ApiError ? error.message : "Request failed"),
		onSuccess: (contract) => {
			// The server stores it trimmed and lowercased.
			const stored = contract.acceptSound ?? "";
			setSaved(stored);
			setValue(stored);
			toast.success(
				stored === "" ? "Generic accept sound restored" : "Accept sound saved"
			);
			router.refresh();
		},
	});
	const next = value.trim();
	return (
		<form
			className="space-y-1.5 border-b pb-3"
			onSubmit={(e) => {
				e.preventDefault();
				save.mutate(next);
			}}
		>
			<Label htmlFor="contract-accept-sound">Accept voice line</Label>
			<div className="flex gap-2">
				<Input
					autoComplete="off"
					className="font-mono"
					id="contract-accept-sound"
					maxLength={120}
					onChange={(e) => setValue(e.target.value)}
					placeholder="vo/announcer_success.mp3"
					spellCheck={false}
					value={value}
				/>
				<Button
					busy={save.isPending}
					disabled={next === saved}
					size="sm"
					type="submit"
					variant="outline"
				>
					Save
				</Button>
			</div>
			<p className="text-muted-foreground text-xs">
				A stock TF2 or Titan content sound, as a path under sound/. Players hear
				it when they accept this contract in game; leave it empty for the
				generic accept sound. New Titan content sounds download from the next
				map on.
			</p>
		</form>
	);
}
