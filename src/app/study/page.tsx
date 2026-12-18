import type { Metadata } from "next";
import { Suspense } from "react";
import { GuestStudy } from "./GuestStudy";

export const metadata: Metadata = { title: "Your study guide" };
export default function Page() {
  return <Suspense fallback={null}><GuestStudy /></Suspense>;
}
