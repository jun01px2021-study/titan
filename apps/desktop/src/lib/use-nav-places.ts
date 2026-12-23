import { useNavLayout } from "./nav-layout-store";
import { type NavPlaces, navPlaces } from "./nav-places";
import { useAccount } from "./queries";

/** The sidebar and the account menu as this player arranged them. */
export function useNavPlaces(current: string): NavPlaces {
	const account = useAccount().data;
	return navPlaces(useNavLayout(), current, {
		signedIn: Boolean(account),
		steamId: account?.user.steamId,
	});
}
