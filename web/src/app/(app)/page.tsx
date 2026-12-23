"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useMe } from "@/components/AppShell";

export default function Home() {
  const { me } = useMe();
  const router = useRouter();
  useEffect(() => {
    router.replace(me.role === "coach" ? "/coach" : "/inicio");
  }, [me, router]);
  return null;
}
