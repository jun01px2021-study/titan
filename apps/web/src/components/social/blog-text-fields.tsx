"use client";

import {
	BLOG_CONTENT_MAX,
	BLOG_PATCH_NUMBER_MAX,
	BLOG_TITLE_MAX,
} from "@hype/contracts/blog-drafts";
import { Field, FieldLabel } from "@hype/ui/components/field";
import { Input } from "@hype/ui/components/input";
import type { ReactNode } from "react";

import { PictureField } from "@/components/core/picture-field";
import {
	MarkdownEditor,
	MarkdownPreview,
} from "@/components/social/markdown-editor";

/** What every blog post has, written by staff or by a writer. */
export interface BlogTextValues {
	banner: string;
	content: string;
	patchNumber: string;
	title: string;
}

export const EMPTY_BLOG_TEXT: BlogTextValues = {
	banner: "",
	content: "",
	patchNumber: "",
	title: "",
};

/** Title, text, banner and linked patch: the fields of the blog editors. */
export function BlogTextFields({
	values,
	onChange,
}: {
	values: BlogTextValues;
	onChange: (patch: Partial<BlogTextValues>) => void;
}) {
	return (
		<>
			<Field>
				<FieldLabel htmlFor="title">Title</FieldLabel>
				<Input
					id="title"
					maxLength={BLOG_TITLE_MAX}
					onChange={(e) => onChange({ title: e.target.value })}
					value={values.title}
				/>
			</Field>
			<Field>
				<FieldLabel htmlFor="content">Content</FieldLabel>
				<MarkdownEditor
					id="content"
					maxLength={BLOG_CONTENT_MAX}
					onChange={(content) => onChange({ content })}
					rows={14}
					value={values.content}
				/>
			</Field>
			<Field>
				<FieldLabel htmlFor="banner">Banner</FieldLabel>
				<PictureField
					id="banner"
					onChange={(banner) => onChange({ banner })}
					value={values.banner}
				/>
			</Field>
			<Field>
				<FieldLabel htmlFor="patch">Linked patch number</FieldLabel>
				<Input
					id="patch"
					maxLength={BLOG_PATCH_NUMBER_MAX}
					onChange={(e) => onChange({ patchNumber: e.target.value })}
					placeholder="e.g. 2.5 (optional)"
					value={values.patchNumber}
				/>
			</Field>
		</>
	);
}

/** The form, with the text as it will look beside it on a wide screen. */
export function BlogEditorLayout({
	form,
	content,
}: {
	form: ReactNode;
	content: string;
}) {
	return (
		<div className="grid gap-6 lg:grid-cols-2">
			<div>{form}</div>
			<div className="hidden rounded-lg bg-tint p-4 lg:block">
				<p className="mb-2 font-medium text-muted-foreground text-xs uppercase">
					Preview
				</p>
				<MarkdownPreview content={content} />
			</div>
		</div>
	);
}
