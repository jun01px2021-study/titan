"use client";

import { pictureReportId } from "@hype/contracts/gallery-picture-report";
import { galleryVideoFile } from "@hype/contracts/gallery-videos";
import { linkTargetProps } from "@hype/contracts/own-site";
import { ExpandIcon, FlagIcon, LinkIcon } from "lucide-react";
import type { ReactNode } from "react";

import {
	MediaViewer,
	VIEWER_BUTTON,
	type ViewerItem,
} from "@/components/media-viewer/media-viewer";
import { ReportContentDialog } from "@/components/support/report-content-dialog";
import { toast } from "@/lib/toast";

import type { GalleryImage, GalleryStoredSetId } from "./types";
import { captionOf, imageSrc, whenLabel } from "./wall-layout";

async function copyLink() {
	try {
		await navigator.clipboard.writeText(window.location.href);
		toast.success("Link copied.");
	} catch {
		toast.error("Could not copy the link.");
	}
}

/**
 * A gallery picture as a viewer item: the 1600 px file, its title, who sent
 * it in and its date. A date alone is not a caption: it only follows those.
 * A video plays over its still, which stands in for it everywhere else.
 */
export function galleryItem(
	image: GalleryImage,
	base: string,
	set: GalleryStoredSetId
): ViewerItem {
	const title = captionOf(image);
	const by = image.credit ? `By ${image.credit.name}` : null;
	const facts = [by, title || by ? whenLabel(image) : null].filter(Boolean);
	return {
		id: image.id,
		src: imageSrc(base, set, image.id, 1600),
		thumb: imageSrc(base, set, image.id, 480),
		video: image.video
			? `${base}/${set}/${galleryVideoFile(image.id)}`
			: undefined,
		width: image.width,
		height: image.height,
		alt: title ?? whenLabel(image),
		caption: title ?? undefined,
		meta: facts.join(" · ") || undefined,
	};
}

/**
 * The gallery's viewer around its wall (`children`, whose tiles are
 * `ViewerTrigger`s). Arrow keys, the side buttons or a swipe go to the
 * neighbours; Esc closes. The open picture has buttons to copy its link
 * (the address has `?photo=`), open the full-size file and report it: the
 * report window of posts opens over the picture (#2062, media-viewer.css).
 */
export function Lightbox({
	images,
	set,
	base,
	total,
	open,
	openId,
	onOpenChange,
	onOpenIdChange,
	children,
}: {
	images: GalleryImage[];
	set: GalleryStoredSetId;
	base: string;
	/** Pictures in this view, loaded or not ("12 of 1,574"). */
	total: number;
	open: boolean;
	openId: string | null;
	onOpenChange: (open: boolean) => void;
	onOpenIdChange: (id: string) => void;
	children: ReactNode;
}) {
	return (
		<MediaViewer
			actions={(item) => {
				const file = item.video ?? item.src;
				const openLabel = item.video ? "Open the video file" : "Open full size";
				return (
					<>
						<button
							aria-label="Copy link"
							className={VIEWER_BUTTON}
							onClick={copyLink}
							title="Copy link"
							type="button"
						>
							<LinkIcon aria-hidden="true" />
						</button>
						<a
							aria-label={openLabel}
							className={VIEWER_BUTTON}
							href={file}
							{...linkTargetProps(file)}
							title={openLabel}
						>
							<ExpandIcon aria-hidden="true" />
						</a>
						<ReportContentDialog
							key={item.id}
							targetId={pictureReportId({ key: item.id, set })}
							trigger={
								<button
									aria-label="Report"
									className={VIEWER_BUTTON}
									title="Report"
									type="button"
								/>
							}
							type="gallery_picture"
						>
							<FlagIcon aria-hidden="true" />
						</ReportContentDialog>
					</>
				);
			}}
			items={images.map((image) => galleryItem(image, base, set))}
			onOpenChange={onOpenChange}
			onValueChange={onOpenIdChange}
			open={open}
			total={total}
			value={openId ?? undefined}
		>
			{children}
		</MediaViewer>
	);
}
