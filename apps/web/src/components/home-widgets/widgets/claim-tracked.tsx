"use client";

import type { ContractsHub, HubContract } from "@hype/contracts/contracts-hub";

import { ClaimButton } from "@/components/contracts-hub/claim-button";
import { useHubActions } from "@/components/contracts-hub/use-hub-actions";

/** Claims a finished contract right on the home page (#2030). */
export function ClaimTracked({
	contract,
	hub,
	name,
}: {
	contract: HubContract;
	hub: ContractsHub;
	name: string;
}) {
	const { onClaim, pending } = useHubActions(hub);
	return (
		<ClaimButton
			aria-label={`Claim ${name}`}
			busy={pending.includes(contract.id)}
			className="shrink-0 bg-success text-background hover:bg-success/90"
			contracts={[contract]}
			onClaim={onClaim}
			size="sm"
		>
			Claim
		</ClaimButton>
	);
}
