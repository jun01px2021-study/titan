// Every tab of the Contracts page: the Handler stands above them (#1602),
// except on the board's three tabs, where he is in the banner (#1667). He is
// mounted once, here, so a change of tab keeps him in place and his 3D model
// loads one time; he talks about the tab that is open.
import type { ReactNode } from "react";

import { TabsMerchant } from "@/components/contracts-hub/tabs-merchant";

export default function ContractsLayout({ children }: { children: ReactNode }) {
	return (
		<>
			<TabsMerchant />
			{children}
		</>
	);
}
