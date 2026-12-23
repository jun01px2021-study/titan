import type { Metadata } from "next";

import { BankRoute } from "@/components/commerce/bank-route";
import { bankSeo } from "@/config/bank-pages";
import type { PageSearchParams } from "@/lib/search-query";
import { pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata(bankSeo("convert"));

export default function BankConvertPage({
	searchParams,
}: {
	searchParams: Promise<PageSearchParams>;
}) {
	return <BankRoute searchParams={searchParams} tab="convert" />;
}
