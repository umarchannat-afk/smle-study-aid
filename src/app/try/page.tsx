import type { Metadata } from "next";
import { PublicHeader } from "@/components/public/PublicHeader";
import { PublicFooter } from "@/components/public/PublicFooter";
import { TryUpload } from "./TryUpload";

export const metadata: Metadata = { title: "Upload your first lecture — free" };
export default function Page() {
  return <><PublicHeader /><TryUpload /><PublicFooter /></>;
}
