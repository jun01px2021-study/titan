import {
	Empty,
	EmptyDescription,
	EmptyHeader,
	EmptyMedia,
	EmptyTitle,
} from "@hype/ui/components/empty";
import { LockIcon, UserXIcon } from "lucide-react";
import type { Metadata, Route } from "next";
import Link from "next/link";
import { newTradePath } from "@/components/market/new-trade-path";
import { OfferBuilder } from "@/components/market/offer-builder/offer-builder";
import { BOARD_HREF } from "@/components/market/posts/board-query";
import { PostOfferEntry } from "@/components/market/posts/post-offer-entry";
import type { PartnerCheck } from "@/components/market/types";
import { PageContainer, PageHeader } from "@/components/site/page-header";
import { SignInRequired } from "@/components/site/sign-in-required";
import { TradeScore } from "@/components/trade-reputation/trade-score";
import { apiGetOrNull } from "@/lib/api";
import { NOINDEX } from "@/lib/seo";
import { getMe } from "@/lib/session";

export const metadata: Metadata = { ...NOINDEX, title: "New Trade Offer" };

function Message({
	action = { href: "/trading", label: "Back to trade offers" },
	title,
	description,
	icon,
}: {
	action?: { href: string; label: string };
	title: string;
	description?: string;
	icon?: React.ReactNode;
}) {
	return (
		<Empty className="border border-dashed">
			<EmptyHeader>
				{icon ? <EmptyMedia variant="icon">{icon}</EmptyMedia> : null}
				<EmptyTitle>{title}</EmptyTitle>
				{description ? (
					<EmptyDescription>{description}</EmptyDescription>
				) : null}
			</EmptyHeader>
			<Link className="text-sm underline" href={action.href as Route}>
				{action.label}
			</Link>
		</Empty>
	);
}

/** Unknown partner → null (404); other failures reach the error boundary. */
const checkPartner = (partner: string, secret: string) =>
	apiGetOrNull<PartnerCheck>("/api/market/trades/partner", {
		partner,
		secret,
	});

/**
 * Legacy trade?partner=<id>&secret=<key> (trade URL). Without the secret it is
 * the link of "Send trade offer" on a profile (#1738): the partner's setting
 * decides. With ?post=<id> it is "Make an offer" on a trade post (#2022): the
 * post names the partner.
 */
export default async function NewTradePage({
	searchParams,
}: {
	searchParams: Promise<{ partner?: string; post?: string; secret?: string }>;
}) {
	const { partner, post, secret = "" } = await searchParams;
	const me = await getMe();
	let body: React.ReactNode;
	if (!me) {
		body = (
			<SignInRequired
				callbackURL={newTradePath({ partner, post, secret })}
				description="Trade offers are tied to your Steam account."
				title="Sign in to send a trade offer"
			/>
		);
	} else if (post) {
		return <PostOfferEntry postId={post} />;
	} else if (partner) {
		const check = await checkPartner(partner, secret);
		if (!check) {
			body = <Message icon={<UserXIcon />} title="This user does not exist." />;
		} else if (check.status === "self") {
			body = <Message title="You cannot trade with yourself." />;
		} else if (check.status === "mismatch") {
			body = (
				<Message
					description="Ask your partner for their current trade URL."
					title={
						secret
							? "The secret key provided does not match."
							: `You need ${check.partner.name}'s trade URL.`
					}
				/>
			);
		} else if (check.status === "closed") {
			body = (
				<Message
					icon={<LockIcon />}
					title={`${check.partner.name} isn't taking trade offers from you.`}
				/>
			);
		} else if (check.status === "private") {
			body = (
				<Message
					icon={<LockIcon />}
					title={`${check.partner.name}'s inventory is set to private.`}
				/>
			);
		} else {
			return (
				<PageContainer>
					<PageHeader
						badge={<TradeScore always steamId={check.partner.steamId} />}
						description="Pick what each side gives. Nothing is held until your partner accepts."
						title={`Trading with ${check.partner.name}`}
					/>
					<OfferBuilder
						partner={check.partner}
						partnerRef={partner}
						secret={secret}
					/>
				</PageContainer>
			);
		}
	} else {
		body = (
			<Message
				action={{ href: BOARD_HREF, label: "Find a trade on the Outpost" }}
				description="Press Make an offer on a trade post, or open a player's trade URL."
				title="Who do you want to trade with?"
			/>
		);
	}
	return (
		<PageContainer>
			<PageHeader title="New trade offer" />
			{body}
		</PageContainer>
	);
}
