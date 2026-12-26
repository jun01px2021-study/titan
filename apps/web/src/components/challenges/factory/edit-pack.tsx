"use client";

// The window that edits a campaign (#2089), opened from the list of campaigns.
import type { FactorySetDetail } from "@hype/contracts/challenge-factory";
import { Button } from "@hype/ui/components/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@hype/ui/components/dialog";
import { Skeleton } from "@hype/ui/components/skeleton";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";

import { ConfirmDialog } from "@/components/core/confirm-button";
import { api } from "@/lib/api-client";

import type { FactoryOptions } from "../types";
import { errorMessage } from "../utils";
import { EditForm } from "./edit-form";
import { OPTIONS_KEY } from "./shared";

export interface EditedPack {
	id: string;
	name: string;
}

function LoadedPack({
	onChanged,
	onClose,
	onSaved,
	options,
	pack,
}: {
	onChanged: (changed: boolean) => void;
	onClose: () => void;
	onSaved: () => void;
	options: FactoryOptions;
	pack: EditedPack;
}) {
	const { data, error, refetch } = useQuery({
		// Always what is stored now: the form starts from it.
		gcTime: 0,
		queryFn: () =>
			api.get<{ set: FactorySetDetail }>(
				`/api/challenges/factory/sets/${pack.id}`
			),
		queryKey: [...OPTIONS_KEY, "set", pack.id],
		refetchOnWindowFocus: false,
		retry: false,
	});
	if (data) {
		return (
			<EditForm
				onChanged={onChanged}
				onClose={onClose}
				onSaved={onSaved}
				options={options}
				set={data.set}
			/>
		);
	}
	return (
		<div className="space-y-4">
			<DialogHeader>
				<DialogTitle>Edit campaign</DialogTitle>
				<DialogDescription>
					{error ? errorMessage(error) : `Loading ${pack.name}`}
				</DialogDescription>
			</DialogHeader>
			{error ? (
				<Button onClick={() => refetch()} type="button" variant="outline">
					Try again
				</Button>
			) : (
				<div aria-busy="true" className="space-y-3">
					<Skeleton className="h-9 w-full" />
					<Skeleton className="h-20 w-full" />
					<Skeleton className="h-13 w-full" />
					<Skeleton className="h-13 w-full" />
				</div>
			)}
		</div>
	);
}

/** `pack` null = closed. */
export function EditPack({
	onClose,
	options,
	pack,
}: {
	onClose: () => void;
	options: FactoryOptions;
	pack: EditedPack | null;
}) {
	const [changed, setChanged] = useState(false);
	const [asking, setAsking] = useState(false);
	const leave = () => {
		setChanged(false);
		setAsking(false);
		onClose();
	};
	const close = () => (changed ? setAsking(true) : leave());
	return (
		<>
			<Dialog
				onOpenChange={(open) => {
					if (!open) {
						close();
					}
				}}
				open={pack !== null}
			>
				<DialogContent className="sm:max-w-2xl">
					{pack ? (
						<LoadedPack
							key={pack.id}
							onChanged={setChanged}
							onClose={close}
							onSaved={leave}
							options={options}
							pack={pack}
						/>
					) : null}
				</DialogContent>
			</Dialog>
			<ConfirmDialog
				confirmLabel="Leave"
				description="Your changes to this campaign are not saved yet."
				destructive
				onConfirm={leave}
				onOpenChange={setAsking}
				open={asking}
				title="Leave without saving?"
			/>
		</>
	);
}
