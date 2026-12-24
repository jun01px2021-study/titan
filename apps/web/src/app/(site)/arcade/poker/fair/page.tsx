import type {
	PokerOwnVerification,
	PokerVerification,
} from "@hype/contracts/poker";
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@hype/ui/components/card";
import { CheckIcon, XIcon } from "lucide-react";
import type { Metadata } from "next";

import { DeckHashes, ShownCards } from "@/components/casino/poker/deck-view";
import { POKER_API } from "@/components/casino/poker/paths";
import { handName } from "@/components/casino/poker/words";
import { FairRow, ProvablyFairCard } from "@/components/casino/provably-fair";
import { VerifyForm } from "@/components/casino/verify-form";
import { ViewerDate } from "@/components/core/viewer-date";
import { breadcrumbList, JsonLd } from "@/components/seo/json-ld";
import { apiGetOrNull } from "@/lib/api";
import { pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata({
	description:
		"Check a poker hand after it is over: paste its hash to see the hash of every card and open the cards that were shown, then rebuild the SHA-256 hashes yourself.",
	path: "/arcade/poker/fair",
	title: "Poker fairness",
});

const HASH_RE = /^[a-f0-9]{64}$/i;

async function Result({ hash }: { hash: string }) {
	const result = await apiGetOrNull<PokerVerification>(POKER_API.verify, {
		hash,
	});
	if (!result) {
		return (
			<p className="text-muted-foreground text-sm">
				The hand has either not yet ended or does not exist.
			</p>
		);
	}
	// Null for a visitor, and for a player who was not in this hand.
	const own = await apiGetOrNull<PokerOwnVerification>(POKER_API.verifyMine, {
		hash,
	});
	return (
		<div className="space-y-4">
			<p
				className={`flex items-center gap-2 font-medium ${result.matches ? "text-success" : "text-destructive"}`}
			>
				{result.matches ? (
					<CheckIcon className="size-4" />
				) : (
					<XIcon className="size-4" />
				)}
				{result.matches ? "Verified" : "Hash mismatch"}
			</p>
			<dl className="divide-y">
				<FairRow label="Hand" value={handName(result.table, result.number)} />
				<FairRow
					label="Date"
					value={<ViewerDate at={result.settledAt} format="time" />}
				/>
				<FairRow label="Public seed" value={result.publicSeed} />
				<FairRow label="Hash before the deal" value={result.hash} />
				<FairRow label="Recomputed hash" value={result.computedHash} />
			</dl>
			<ShownCards
				board={result.board}
				own={own?.cards ?? []}
				shown={result.shown}
			/>
			<DeckHashes deck={result.deck} />
		</div>
	);
}

export default async function PokerFairPage({
	searchParams,
}: {
	searchParams: Promise<{ hash?: string }>;
}) {
	const { hash } = await searchParams;
	const valid = typeof hash === "string" && HASH_RE.test(hash);
	return (
		<div className="space-y-4">
			<JsonLd
				data={breadcrumbList([
					{ name: "Arcade", path: "/arcade" },
					{ name: "Poker", path: "/arcade/poker" },
					{ name: "Provably fair", path: "/arcade/poker/fair" },
				])}
			/>
			<Card>
				<CardHeader>
					<CardTitle>Verify hash</CardTitle>
					<CardDescription>
						Paste the hash of a hand that is over to check its deck and the
						cards that were shown.
					</CardDescription>
				</CardHeader>
				<CardContent className="space-y-4">
					<VerifyForm
						action="/arcade/poker/fair"
						defaultValue={valid ? hash : ""}
					/>
					{valid ? <Result hash={hash} /> : null}
					{hash && !valid ? (
						<p className="text-destructive text-sm">
							That is not a valid hash.
						</p>
					) : null}
				</CardContent>
			</Card>
			<ProvablyFairCard
				snippet={`const hand = 123;
const publicSeed = "8509873841";
const deck = ["9b1c...", "e07a..."]; // the hashes of all 52 cards
// One card that lay open
const card = { card: "Ah", position: 7, salt: "5d41..." };
// Node.js
const { createHash } = require("crypto");
const sha256 = (text) => createHash("sha256").update(text).digest("hex");
const hash = sha256(\`\${publicSeed}-\${hand}-\${deck.join("-")}\`);
const lock = sha256(\`\${hand}-\${card.position}-\${card.salt}-\${card.card}\`);
console.log(\`The deck of hand \${hand} has the hash \${hash}\`);
console.log(\`The card is right: \${lock === deck[card.position - 1]}\`);`}
				variables={[
					["publicSeed", "Ten random digits, shown before the deal"],
					["hand", "The number of the hand"],
					["position", "The place of a card in the shuffled deck, 1 to 52"],
					[
						"salt",
						"64 characters that belong to one card only, shown when the card lay open",
					],
					["card", "Two letters: rank and suit, for example Ah"],
					[
						"deck",
						"The 52 card hashes in the order of the deck: sha256 of hand, position, salt and card joined with '-'",
					],
					[
						"hash",
						"sha256 of the public seed, the hand and the 52 card hashes joined with '-', shown before the deal",
					],
				]}
			>
				The 52 cards are shuffled before the deal. Each card gets its own hash,
				and one hash over all of them is shown before anybody has cards, so no
				card can be changed afterwards. The cards go out in the order of the
				deck: one to each player from the left of the dealer button, a second
				one to each, then the five on the table.
			</ProvablyFairCard>
		</div>
	);
}
