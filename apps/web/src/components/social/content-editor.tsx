"use client";

import { Button } from "@hype/ui/components/button";
import {
	Field,
	FieldDescription,
	FieldGroup,
	FieldLabel,
} from "@hype/ui/components/field";
import { Switch } from "@hype/ui/components/switch";
import { useMutation } from "@tanstack/react-query";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { errorToast } from "@/components/social/feedback";
import { api } from "@/lib/api-client";
import { toast } from "@/lib/toast";
import {
	BlogEditorLayout,
	BlogTextFields,
	type BlogTextValues,
	EMPTY_BLOG_TEXT,
} from "./blog-text-fields";
import { blogHref } from "./content-cards";

/** Whether readers see it, and whether the home page keeps it on top. */
interface StateValues {
	pinned: boolean;
	visible: boolean;
}

export interface BlogEditorValues extends BlogTextValues, StateValues {}

function Toggles({
	values,
	onChange,
}: {
	values: StateValues;
	onChange: (patch: Partial<StateValues>) => void;
}) {
	return (
		<div className="grid gap-3 sm:grid-cols-2">
			<Field orientation="horizontal">
				<Switch
					checked={values.visible}
					id="visible"
					onCheckedChange={(v) => onChange({ visible: Boolean(v) })}
				/>
				<FieldLabel htmlFor="visible">
					{values.visible ? "Public" : "Private (draft)"}
				</FieldLabel>
			</Field>
			<Field orientation="horizontal">
				<Switch
					checked={values.pinned}
					id="pinned"
					onCheckedChange={(v) => onChange({ pinned: Boolean(v) })}
				/>
				<FieldLabel htmlFor="pinned">
					{values.pinned ? "Pinned to home news" : "Not pinned"}
				</FieldLabel>
			</Field>
		</div>
	);
}

/** Blog create / edit form (legacy blog.php editor). */
export function BlogEditor({
	id,
	initial,
}: {
	id?: string;
	initial?: BlogEditorValues;
}) {
	const router = useRouter();
	const [values, setValues] = useState<BlogEditorValues>(
		initial ?? { ...EMPTY_BLOG_TEXT, pinned: false, visible: false }
	);
	const set = (patch: Partial<BlogEditorValues>) =>
		setValues((v) => ({ ...v, ...patch }));
	const save = useMutation({
		mutationFn: () =>
			id
				? api.patch<{ id: string }>(`/api/social/blog/${id}`, values)
				: api.post<{ id: string }>("/api/social/blog", values),
		onError: (error) => errorToast(error),
		onSuccess: ({ id: savedId }) => {
			toast.success(id ? "Blog post updated" : "Blog post created");
			router.push(blogHref(savedId));
			router.refresh();
		},
	});
	return (
		<BlogEditorLayout
			content={values.content}
			form={
				<FieldGroup>
					<BlogTextFields onChange={set} values={values} />
					<Toggles onChange={set} values={values} />
					<FieldDescription>
						Publishing (Private → Public) resets the date and announces the post
						in the feed.
					</FieldDescription>
					<div className="flex justify-end gap-2">
						<Button onClick={() => router.back()} type="button" variant="ghost">
							Cancel
						</Button>
						<Button
							busy={save.isPending}
							disabled={!(values.title.trim() && values.content.trim())}
							onClick={() => save.mutate()}
						>
							{id ? "Update" : "Post"}
						</Button>
					</div>
				</FieldGroup>
			}
		/>
	);
}
