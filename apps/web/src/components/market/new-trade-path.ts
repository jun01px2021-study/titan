/**
 * The address of the trade offer page for a trade post or a player's trade
 * URL, to come back to after signing in. A post stands above a partner, as on
 * the page itself.
 */
export function newTradePath({
	partner,
	post,
	secret,
}: {
	partner?: string;
	post?: string;
	secret?: string;
}): string {
	const query = new URLSearchParams();
	if (post) {
		query.set("post", post);
	} else if (partner) {
		query.set("partner", partner);
		if (secret) {
			query.set("secret", secret);
		}
	}
	return query.size > 0 ? `/trading/new?${query}` : "/trading/new";
}
