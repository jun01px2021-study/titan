"use client";

import { ThemeProvider as NextThemesProvider, useTheme } from "next-themes";
import { type ReactNode, useEffect } from "react";

import { showTheme } from "@/lib/page-theme";

function ShownTheme({ nonce }: { nonce?: string }) {
	const { resolvedTheme } = useTheme();
	useEffect(() => {
		showTheme(resolvedTheme === "light" ? "light" : "dark", nonce);
	}, [nonce, resolvedTheme]);
	return null;
}

/**
 * next-themes keeps the choice and tells it to other tabs; lib/page-theme.ts
 * puts it on <html>, only when it changes. So next-themes gets no attribute to
 * write, and PageThemeScript (app/layout.tsx) does the part before the paint.
 */
export function ThemeProvider({
	children,
	nonce,
}: {
	children: ReactNode;
	nonce?: string;
}) {
	return (
		<NextThemesProvider
			attribute={[]}
			defaultTheme="dark"
			enableColorScheme={false}
			enableSystem
			nonce={nonce}
		>
			<ShownTheme nonce={nonce} />
			{children}
		</NextThemesProvider>
	);
}
