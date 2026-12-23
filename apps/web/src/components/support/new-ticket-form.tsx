"use client";

import type { TicketCategoryGroup } from "@hype/contracts/support";
import { Button } from "@hype/ui/components/button";
import { Field, FieldGroup, FieldLabel } from "@hype/ui/components/field";
import { Input } from "@hype/ui/components/input";
import { OptionSelect } from "@hype/ui/components/option-select";
import type { Route } from "next";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { MarkdownEditor } from "@/components/social/markdown-editor";
import { useSubmit } from "@/components/support/use-submit";
import { useFormErrors } from "@/hooks/use-form-errors";
import { api } from "@/lib/api-client";

export function NewTicketForm({ groups }: { groups: TicketCategoryGroup[] }) {
	const router = useRouter();
	const [category, setCategory] = useState("");
	const [subject, setSubject] = useState("");
	const [message, setMessage] = useState("");
	const form = useFormErrors();
	const submit = useSubmit(
		() =>
			api.post<{ number: number }>("/api/support/tickets", {
				category,
				message,
				subject,
			}),
		{
			onSuccess: (r) => router.push(`/tickets/${r.number}` as Route),
			success: (r) => `Ticket #${r.number} opened. Staff reply on the ticket.`,
		}
	);
	return (
		<form
			noValidate
			onSubmit={form.onSubmit(
				() => submit.mutate(undefined),
				() => ({
					"ticket-message": message.trim() ? null : "This field is required.",
					"ticket-subject": subject.trim() ? null : "This field is required.",
				})
			)}
		>
			<FieldGroup>
				<Field>
					<FieldLabel htmlFor="ticket-category">Category</FieldLabel>
					<OptionSelect
						id="ticket-category"
						onValueChange={(next) => {
							setCategory(next);
							form.clear("ticket-category");
						}}
						{...form.invalid("ticket-category")}
						options={groups.map((g) => ({
							label: g.label,
							options: g.options.map((o) => ({ label: o, value: o })),
						}))}
						placeholder="Select a category"
						required
						value={category}
					/>
					{form.error("ticket-category")}
				</Field>
				<Field>
					<FieldLabel htmlFor="ticket-subject">Subject</FieldLabel>
					<Input
						id="ticket-subject"
						maxLength={150}
						onChange={(e) => {
							setSubject(e.target.value);
							form.clear("ticket-subject");
						}}
						{...form.invalid("ticket-subject")}
						placeholder="Overview of the issue"
						required
						value={subject}
					/>
					{form.error("ticket-subject")}
				</Field>
				<Field>
					<FieldLabel htmlFor="ticket-message">Message</FieldLabel>
					<MarkdownEditor
						describedBy={form.invalid("ticket-message")["aria-describedby"]}
						id="ticket-message"
						invalid={form.invalid("ticket-message")["aria-invalid"]}
						maxLength={8000}
						onChange={(value) => {
							setMessage(value);
							form.clear("ticket-message");
						}}
						placeholder="Please clearly describe the issue with great detail. You should include evidence where appropriate."
						rows={11}
						value={message}
					/>
					{form.error("ticket-message")}
				</Field>
				<div className="flex justify-end">
					<Button busy={submit.isPending} type="submit">
						{submit.isPending ? "Opening…" : "Open ticket"}
					</Button>
				</div>
			</FieldGroup>
		</form>
	);
}
