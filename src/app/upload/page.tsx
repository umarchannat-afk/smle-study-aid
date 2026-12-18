"use client";
import { useEffect } from "react";
export default function Page() {
  useEffect(() => { location.replace("/try/"); }, []);
  return null;
}
