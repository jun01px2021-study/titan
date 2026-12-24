"use client";

// The attributes of one weapon of a balance list in a window (#1706), for
// staff. It loads the attribute catalogue, so pages import it when it opens.

import { balanceProblems } from "@hype/contracts/balance/limits";
import type {
	BalanceAttribute,
	BalanceListId,
	BalanceWeapon,
} from "@hype/contracts/balance/lists";
import { Button } from "@hype/ui/components/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@hype/ui/components/dialog";
import { useState } from "react";

import { AttributeFields } from "@/components/balance/attribute-fields";
import { WeaponTile } from "@/components/balance/weapon-tile";

export interface EditorProps {
	list: BalanceListId;
	/** What the servers have for this weapon. */
	live: readonly BalanceAttribute[];
	onOpenChange: (open: boolean) => void;
	onSave: (attributes: BalanceAttribute[]) => void;
	open: boolean;
	saveLabel: string;
	/** With the attributes the boxes start with. */
	weapon: BalanceWeapon;
}

/** One weapon's attributes; `onSave` gets the whole new set. */
export function WeaponEditor({
	list,
	live,
	onOpenChange,
	onSave,
	open,
	saveLabel,
	weapon,
}: EditorProps) {
	const [rows, setRows] = useState<BalanceAttribute[]>(weapon.attributes);
	const isValid = balanceProblems(list, rows, live).length === 0;
	return (
		<Dialog onOpenChange={onOpenChange} open={open}>
			<DialogContent className="sm:max-w-xl">
				<DialogHeader>
					<DialogTitle className="flex items-center gap-3">
						<WeaponTile id={weapon.id} />
						<span className="min-w-0 break-words">{weapon.name}</span>
					</DialogTitle>
					<DialogDescription>
						{rows.length === 0
							? "No attributes: the weapon plays as in normal TF2."
							: "Each value has the lowest and highest it may be."}
					</DialogDescription>
				</DialogHeader>
				<AttributeFields
					list={list}
					live={live}
					onChange={setRows}
					rows={rows}
				/>
				<DialogFooter>
					<Button
						disabled={!isValid}
						onClick={() => {
							onSave(rows);
							onOpenChange(false);
						}}
					>
						{saveLabel}
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
}
