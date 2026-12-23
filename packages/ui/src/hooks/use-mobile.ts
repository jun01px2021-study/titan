import * as React from "react";

import { PHONE_QUERY } from "../lib/phone";

export function useIsMobile() {
	const [isMobile, setIsMobile] = React.useState<boolean | undefined>(
		undefined
	);

	React.useEffect(() => {
		const mql = window.matchMedia(PHONE_QUERY);
		const onChange = () => setIsMobile(mql.matches);
		mql.addEventListener("change", onChange);
		onChange();
		return () => mql.removeEventListener("change", onChange);
	}, []);

	return !!isMobile;
}
