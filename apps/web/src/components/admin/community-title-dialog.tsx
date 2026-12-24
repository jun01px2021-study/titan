"use client";

import {
	COMMUNITY_TITLE_MAX,
	COMMUNITY_TITLE_MIN,
	COMMUNITY_TITLE_NAME,
	type CommunityTitle,
	type CommunityTitleInput,
} from "@hype/contracts/community-titles";
import { Button } from "@hype/ui/components/button";
import { ColorPicker } from "@hype/ui/components/color-picker";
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
import { Textarea } from "@hype/ui/components/textarea";
import { useMutation } from "@tanstack/react-query";
import { useState } from "react";

import { MIN_REASON_LENGTH } from "@/components/core/reason-dialog";
import { useFormErrors } from "@/hooks/use-form-errors";
import { api, errorMessage } from "@/lib/api-client";
import { toast } from "@/lib/toast";

const NAME_ID = "community-title-name";
const COLOR_ID = "community-title-color";
const REASON_ID = "community-title-reason";
const FIRST_COLOR = "#ffb347";

const nameProblem = (name: string): string | null => {
	if (name.length < COMMUNITY_TITLE_MIN) {
		return "Give the title a name.";
	}
	return COMMUNITY_TITLE_NAME.test(name)
		? null
		: "Use letters, digits, spaces and & ' . - only, and start with a letter or digit.";
};

/**
 * Puts a new community title on the list (#192, root): its name, its colour
 * and a reason for the staff log. It stays open when the save fails, so
 * nothing typed is lost.
 */
export function CommunityTitleDialog({
	onAdded,
	onOpenChange,
}: {
	onAdded: () => void;
	onOpenChange: (open: boolean) => void;
}) {
	const [name, setName] = useState("");
	const [color, setColor] = useState(FIRST_COLOR);
	const [reason, setReason] = useState("");
	const form = useFormErrors();
	const save = useMutation({
		mutationFn: (body: CommunityTitleInput) =>
			api.post<CommunityTitle>("/api/admin/community-titles", body),
		onError: (e) => toast.error(errorMessage(e)),
		onSuccess: (title) => {
			toast.success(`${title.name} is on the list`);
			onAdded();
			onOpenChange(false);
		},
	});
	return (
		<Dialog onOpenChange={onOpenChange} open>
			<DialogContent>
				<form
					className="space-y-4"
					noValidate
					onSubmit={form.onSubmit(
						() =>
							save.mutate({ color, name: name.trim(), reason: reason.trim() }),
						() => ({
							[NAME_ID]: nameProblem(name.trim()),
							[REASON_ID]:
								reason.trim().length >= MIN_REASON_LENGTH
									? null
									: "Give a reason for the audit log.",
						})
					)}
				>
					<DialogHeader>
						<DialogTitle>Add a community title</DialogTitle>
						<DialogDescription>
							It joins the list for every player and stays there. Rename or
							recolour it later in the Items manager.
						</DialogDescription>
					</DialogHeader>
					<Field>
						<FieldLabel htmlFor={NAME_ID}>Name</FieldLabel>
						<Input
							id={NAME_ID}
							maxLength={COMMUNITY_TITLE_MAX}
							onChange={(e) => {
								setName(e.target.value);
								form.clear(NAME_ID);
							}}
							value={name}
							{...form.invalid(NAME_ID)}
						/>
						{form.error(NAME_ID)}
						<FieldDescription>
							Players read it as it is, for example Map Designer.
						</FieldDescription>
					</Field>
					<Field>
						<FieldLabel htmlFor={COLOR_ID}>Colour</FieldLabel>
						<ColorPicker
							className="size-9"
							id={COLOR_ID}
							label="Title colour"
							onValueChange={setColor}
							value={color}
						/>
					</Field>
					<Field>
						<FieldLabel htmlFor={REASON_ID}>Reason</FieldLabel>
						<Textarea
							id={REASON_ID}
							maxLength={500}
							onChange={(e) => {
								setReason(e.target.value);
								form.clear(REASON_ID);
							}}
							rows={3}
							value={reason}
							{...form.invalid(REASON_ID)}
						/>
						{form.error(REASON_ID)}
					</Field>
					<DialogFooter>
						<Button
							onClick={() => onOpenChange(false)}
							type="button"
							variant="outline"
						>
							Cancel
						</Button>
						<Button busy={save.isPending} type="submit">
							Add title
						</Button>
					</DialogFooter>
				</form>
			</DialogContent>
		</Dialog>
	);
}
