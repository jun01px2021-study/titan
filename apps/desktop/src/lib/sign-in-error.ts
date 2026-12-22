/** What a sign-in that didn't work says, by its `auth://error` code. */
const TEXT = new Map([
	["access_denied", "Sign-in was cancelled."],
	[
		"keyring",
		"This computer couldn't save your sign-in. Restart the launcher and sign in again.",
	],
	[
		"unreachable",
		"Couldn't finish signing in because titan.tf can't be reached. Check your internet and sign in again.",
	],
]);

export const signInErrorText = (code: string): string =>
	TEXT.get(code) ?? "Sign-in didn't work. Try again.";
