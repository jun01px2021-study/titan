import type { BlackjackVerification } from "@hype/contracts/blackjack";
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@hype/ui/components/card";
import { CheckIcon, XIcon } from "lucide-react";
import type { Metadata } from "next";

import { DealtCards, DeckText } from "@/components/casino/blackjack/deck-view";
import { roundName } from "@/components/casino/blackjack/words";
import { FairRow, ProvablyFairCard } from "@/components/casino/provably-fair";
import { VerifyForm } from "@/components/casino/verify-form";
import { ViewerDate } from "@/components/core/viewer-date";
import { breadcrumbList, JsonLd } from "@/components/seo/json-ld";
import { apiGetOrNull } from "@/lib/api";
import { pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata({
	description:
		"Check a blackjack round after it is over: paste its hash to see the seeds and the whole deck, then rebuild the SHA-256 hash yourself.",
	path: "/arcade/blackjack/fair",
	title: "Blackjack fairness",
});

const HASH_RE = /^[a-f0-9]{64}$/i;

function Result({ result }: { result: BlackjackVerification | null }) {
	if (!result) {
		return (
			<p className="text-muted-foreground text-sm">
				The round has either not yet ended or does not exist.
			</p>
		);
	}
	return (
		<div className="space-y-2">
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
				<FairRow label="Round" value={roundName(result.table, result.number)} />
				<FairRow
					label="Date"
					value={<ViewerDate at={result.settledAt} format="time" />}
				/>
				<FairRow label="Server seed" value={result.serverSeed} />
				<FairRow label="Public seed" value={result.publicSeed} />
				<FairRow label="Deck" value={<DeckText {...result} />} />
				<FairRow label="Hash before the round" value={result.hash} />
				<FairRow label="Recomputed hash" value={result.computedHash} />
			</dl>
			<DealtCards dealer={result.dealer} hands={result.hands} />
		</div>
	);
}

export default async function BlackjackFairPage({
	searchParams,
}: {
	searchParams: Promise<{ hash?: string }>;
}) {
	const { hash } = await searchParams;
	const valid = typeof hash === "string" && HASH_RE.test(hash);
	const result = valid
		? await apiGetOrNull<BlackjackVerification>(
				"/api/casino/blackjack/verify",
				{ hash }
			)
		: null;
	return (
		<div className="space-y-4">
			<JsonLd
				data={breadcrumbList([
					{ name: "Arcade", path: "/arcade" },
					{ name: "Blackjack", path: "/arcade/blackjack" },
					{ name: "Provably fair", path: "/arcade/blackjack/fair" },
				])}
			/>
			<Card>
				<CardHeader>
					<CardTitle>Verify hash</CardTitle>
					<CardDescription>
						Paste the hash of a round that is over to see its seeds and deck.
					</CardDescription>
				</CardHeader>
				<CardContent className="space-y-4">
					<VerifyForm
						action="/arcade/blackjack/fair"
						defaultValue={valid ? hash : ""}
					/>
					{valid ? <Result result={result} /> : null}
					{hash && !valid ? (
						<p className="text-destructive text-sm">
							That is not a valid hash.
						</p>
					) : null}
				</CardContent>
			</Card>
			<ProvablyFairCard
				snippet={`const round = 123;
const serverSeed = "9f5a2ca4ca5fc30d1735b09914f90eea";
const publicSeed = "8509873841";
const deck = "AhTc7s..."; // all 624 letters
// Node.js
const hash = require("crypto")
  .createHash("sha256")
  .update(\`\${serverSeed}-\${publicSeed}-\${round}-\${deck}\`)
  .digest("hex");
console.log(\`The deck of round \${round} has the hash \${hash}\`);`}
				variables={[
					[
						"serverSeed",
						"16 random bytes from a secure generator (hex), shown after the round",
					],
					["publicSeed", "Ten random digits, shown while the round is open"],
					["round", "The number of the round"],
					[
						"deck",
						"The 312 cards of the six decks in their order, two letters each: rank and suit",
					],
					[
						"hash",
						"sha256 of everything above joined with '-', shown before the first bet",
					],
				]}
			>
				Six decks are shuffled when a round opens, and their hash is shown
				before anybody bets, so no card can be changed afterwards. Check any
				past round with the snippet below.
			</ProvablyFairCard>
		</div>
	);
}
