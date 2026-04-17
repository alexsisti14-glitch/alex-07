"use server";

import { redirect } from "next/navigation";
import { getSupabaseServerClient } from "@/lib/auth/supabase";

export async function signInWithMagicLink(formData: FormData) {
  const email = String(formData.get("email") ?? "").trim();
  if (!email) return;
  const supabase = await getSupabaseServerClient();
  await supabase.auth.signInWithOtp({
    email,
    options: { emailRedirectTo: process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000" },
  });
  redirect("/login?sent=1");
}
