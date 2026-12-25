"use client";

import { useEffect } from "react";

/**
 * A link outside the site's own layout (the staff console) to a page that
 * opens in a dialog: here nothing is behind that dialog, so the full page
 * loads instead.
 */
export default function NothingBehind() {
	useEffect(() => window.location.reload(), []);
	return null;
}
