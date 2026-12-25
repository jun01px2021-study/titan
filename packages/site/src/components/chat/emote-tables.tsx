"use client";

import type { EmoteItem } from "@hype/contracts/chat";
import { Button } from "@hype/ui/components/button";
import {
	Empty,
	EmptyDescription,
	EmptyHeader,
	EmptyTitle,
} from "@hype/ui/components/empty";
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "@hype/ui/components/table";
import { XIcon } from "lucide-react";
import type { ReactNode } from "react";

import { RevealEnd, useReveal } from "@/components/site/reveal-end";

import { EmoteCell, Favourites, Submitter, When } from "./emote-cells";

/** Rows shown at first and with each step. */
const CHUNK = 50;

/** Searched words, marked in the emote names. */
type Words = readonly string[];

const EmptyRow = ({ children }: { children: ReactNode }) => (
	<p className="p-6 text-center text-muted-foreground text-sm">{children}</p>
);

/** The viewer's emotes; deletable within 1 hour of creation. */
export function MyEmotesTable({
	items,
	deleting,
	onDelete,
	words = [],
}: {
	items: EmoteItem[];
	deleting: boolean;
	onDelete: (id: string) => void;
	words?: Words;
}) {
	if (items.length === 0) {
		return (
			<EmptyRow>
				{words.length > 0
					? "None of your emotes match."
					: "No emotes found. Why not create one?"}
			</EmptyRow>
		);
	}
	const now = Date.now();
	return (
		<Table>
			<TableHeader>
				<TableRow>
					<TableHead className="w-8" />
					<TableHead>Emote</TableHead>
					<TableHead>Favourites</TableHead>
					<TableHead>Created</TableHead>
				</TableRow>
			</TableHeader>
			<TableBody>
				{items.map((emote) => (
					<TableRow key={emote.id}>
						<TableCell>
							{emote.deletableUntil &&
							new Date(emote.deletableUntil).getTime() > now ? (
								<Button
									aria-label="Delete emote"
									disabled={deleting}
									onClick={() => onDelete(emote.id)}
									size="icon-xs"
									title="Delete (possible within 1 hour of creation)"
									variant="ghost"
								>
									<XIcon />
								</Button>
							) : null}
						</TableCell>
						<TableCell>
							<EmoteCell emote={emote} words={words} />
						</TableCell>
						<TableCell>
							<Favourites emote={emote} />
						</TableCell>
						<TableCell>
							<When iso={emote.createdAt} />
						</TableCell>
					</TableRow>
				))}
			</TableBody>
		</Table>
	);
}

/** The viewer's favourites. */
export function FavouritesTable({
	items,
	star,
	words = [],
}: {
	items: EmoteItem[];
	star: (emote: EmoteItem) => ReactNode;
	words?: Words;
}) {
	if (items.length === 0) {
		return (
			<EmptyRow>
				{words.length > 0
					? "None of your favourites match."
					: "Star an emote to add it to your favourites."}
			</EmptyRow>
		);
	}
	return (
		<Table>
			<TableHeader>
				<TableRow>
					<TableHead className="w-8" />
					<TableHead>Submitter</TableHead>
					<TableHead>Emote</TableHead>
					<TableHead>Favourites</TableHead>
					<TableHead>Created</TableHead>
					<TableHead>Favourited</TableHead>
				</TableRow>
			</TableHeader>
			<TableBody>
				{items.map((emote) => (
					<TableRow key={emote.id}>
						<TableCell>{star(emote)}</TableCell>
						<TableCell>
							<Submitter emote={emote} />
						</TableCell>
						<TableCell>
							<EmoteCell emote={emote} words={words} />
						</TableCell>
						<TableCell>
							<Favourites emote={emote} />
						</TableCell>
						<TableCell>
							<When iso={emote.createdAt} />
						</TableCell>
						<TableCell>
							{emote.favouritedAt ? <When iso={emote.favouritedAt} /> : null}
						</TableCell>
					</TableRow>
				))}
			</TableBody>
		</Table>
	);
}

/**
 * Every other emote (already filtered by the page search), more rows as the
 * end nears the screen (#873); give it a `key` per search and order so it
 * starts again at the top.
 */
export function AllEmotesSection({
	items,
	star,
	words = [],
}: {
	items: EmoteItem[];
	/** Star button per row; omitted when signed out. */
	star?: (emote: EmoteItem) => ReactNode;
	words?: Words;
}) {
	const reveal = useReveal(items.length, CHUNK);
	return (
		<section className="space-y-2">
			<h2 className="font-semibold text-sm">All emotes</h2>
			{items.length === 0 ? (
				<Empty className="border">
					<EmptyHeader>
						<EmptyTitle>No emotes</EmptyTitle>
						<EmptyDescription>
							{words.length > 0 ? "No other emotes match." : "No emotes yet."}
						</EmptyDescription>
					</EmptyHeader>
				</Empty>
			) : (
				<div className="overflow-x-auto rounded-lg bg-tint">
					<Table>
						<TableHeader>
							<TableRow>
								{star ? <TableHead className="w-8" /> : null}
								<TableHead>Submitter</TableHead>
								<TableHead>Emote</TableHead>
								<TableHead>Favourites</TableHead>
								<TableHead>Created</TableHead>
							</TableRow>
						</TableHeader>
						<TableBody>
							{items.slice(0, reveal.shown).map((emote) => (
								<TableRow key={emote.id}>
									{star ? <TableCell>{star(emote)}</TableCell> : null}
									<TableCell>
										<Submitter emote={emote} />
									</TableCell>
									<TableCell>
										<EmoteCell emote={emote} words={words} />
									</TableCell>
									<TableCell>
										<Favourites emote={emote} />
									</TableCell>
									<TableCell>
										<When iso={emote.createdAt} />
									</TableCell>
								</TableRow>
							))}
						</TableBody>
					</Table>
				</div>
			)}
			<RevealEnd noun="emotes" reveal={reveal} />
		</section>
	);
}
