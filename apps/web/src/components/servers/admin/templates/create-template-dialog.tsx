"use client";

import {
	type ServerTemplate,
	TEMPLATE_NAME_MAX,
} from "@hype/contracts/staff-server-templates";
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
import { useState } from "react";

import { useFormErrors } from "@/hooks/use-form-errors";
import { api, errorMessage } from "@/lib/api-client";
import { toast } from "@/lib/toast";

import { templateHref } from "../server-links";
import { TEMPLATES_API, useKeepTemplate } from "./template-queries";

const NAME_ID = "template-name";

/** A new, empty template; the editor it opens fills it in. */
export function CreateTemplateDialog({
	open,
	onOpenChange,
}: {
	open: boolean;
	onOpenChange: (open: boolean) => void;
}) {
	const router = useRouter();
	const keep = useKeepTemplate();
	const form = useFormErrors();
	const [name, setName] = useState("");
	const create = useMutation({
		mutationFn: () =>
			api.post<ServerTemplate>(TEMPLATES_API, { name: name.trim() }),
		onError: (error) =>
			toast.error(errorMessage(error, "Could not create the template")),
		onSuccess: (template) => {
			keep(template);
			toast.success(`Created ${template.name}`);
			onOpenChange(false);
			router.push(templateHref(template.id));
		},
	});
	return (
		<Dialog onOpenChange={onOpenChange} open={open}>
			<DialogContent className="sm:max-w-md">
				<form
					className="space-y-4"
					noValidate
					onSubmit={form.onSubmit(
						() => create.mutate(),
						() => ({
							[NAME_ID]: name.trim() ? null : "Give the template a name.",
						})
					)}
				>
					<DialogHeader>
						<DialogTitle>New server template</DialogTitle>
						<DialogDescription>
							Pick its map pool, plugins, settings and game modes next. No
							server loads it until you assign one.
						</DialogDescription>
					</DialogHeader>
					<Field>
						<FieldLabel htmlFor={NAME_ID}>Name</FieldLabel>
						<Input
							autoComplete="off"
							id={NAME_ID}
							maxLength={TEMPLATE_NAME_MAX}
							onChange={(e) => {
								setName(e.target.value);
								form.clear(NAME_ID);
							}}
							placeholder="MvM"
							value={name}
							{...form.invalid(NAME_ID)}
						/>
						{form.error(NAME_ID)}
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
							Create template
						</Button>
					</DialogFooter>
				</form>
			</DialogContent>
		</Dialog>
	);
}
