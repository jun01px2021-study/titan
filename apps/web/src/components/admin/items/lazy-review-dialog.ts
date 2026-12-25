"use client";

import dynamic from "next/dynamic";

/** The review step before a save, loaded when it opens. */
export const ReviewDialog = dynamic(
	() => import("./review-dialog").then((module) => module.ReviewDialog),
	{ ssr: false }
);
