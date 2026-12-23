import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@hype/ui/components/card";

import { SteamSignInButton } from "@/components/site/steam-sign-in-button";

/**
 * Signed out on the Arcade landing: the way to the 18+ question. Steam
 * sign-in returns to /arcade, where the question (arcade-confirm-card.tsx)
 * then shows.
 */
export function ArcadeSignInCard() {
	return (
		<Card className="w-full max-w-lg">
			<CardHeader>
				<CardTitle>Sign in with Steam to confirm you're 18+</CardTitle>
				<CardDescription>
					Games of chance and chests need it. Titan Farm and The Climb don't.
				</CardDescription>
			</CardHeader>
			<CardContent>
				<SteamSignInButton callbackURL="/arcade" size="default" />
			</CardContent>
		</Card>
	);
}
