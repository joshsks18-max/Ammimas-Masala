import type { Metadata } from "next";
import { TrackClient } from "./TrackClient";

export const metadata: Metadata = { title: "Track your order", robots: { index: false, follow: false }, referrer: "no-referrer" };
export default function TrackPage() { return <TrackClient />; }
