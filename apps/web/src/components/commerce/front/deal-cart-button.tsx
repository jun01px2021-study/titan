"use client";

import { Button } from "@hype/ui/components/button";
import { cn } from "@hype/ui/lib/utils";
import { ShoppingBasketIcon } from "lucide-react";

import { useAddToCart } from "@/components/commerce/hooks";
import { useMe } from "@/hooks/use-me";
import { steamSignInUrl } from "@/lib/steam-sign-in";

/** A large or wide deal's "Add to cart"; signed out it signs in first. */
export function DealCartButton({
	itemId,
	className,
}: {
	itemId: string;
	className?: string;
}) {
	const { data: me } = useMe();
	const addToCart = useAddToCart();
	if (!me) {
		return (
			<Button
				className={cn("max-md:h-11", className)}
				nativeButton={false}
				render={<a href={steamSignInUrl("/shop")} />}
				variant="outline"
			>
				Sign in to buy
			</Button>
		);
	}
	return (
		<Button
			busy={addToCart.isPending}
			className={cn("max-md:h-11", className)}
			onClick={() => addToCart.mutate({ itemId })}
		>
			<ShoppingBasketIcon />
			Add to cart
		</Button>
	);
}
