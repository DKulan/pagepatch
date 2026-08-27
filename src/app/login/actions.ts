"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import {
  getSafePostLoginPath,
  type LoginState,
} from "@/lib/auth/login-state";
import { createClient } from "@/lib/supabase/server";

const loginSchema = z
  .object({
    email: z.email().trim().max(254),
    password: z.string().min(1).max(256),
    next: z.string().max(2048).optional(),
  })
  .strict();

export async function loginAction(
  _previousState: LoginState,
  formData: FormData,
): Promise<LoginState> {
  const parsed = loginSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
    next: formData.get("next") || undefined,
  });

  if (!parsed.success) {
    return { message: "Enter a valid email address and password." };
  }

  const client = await createClient();
  const { error: signInError } = await client.auth.signInWithPassword({
    email: parsed.data.email,
    password: parsed.data.password,
  });

  if (signInError) {
    return { message: "Email or password is incorrect." };
  }

  const {
    data: { user },
  } = await client.auth.getUser();
  const { data: profile } = user
    ? await client
        .from("profiles")
        .select("role")
        .eq("user_id", user.id)
        .single()
    : { data: null };

  if (!user || !profile) {
    await client.auth.signOut({ scope: "local" });
    return { message: "This account is not configured for PagePatch." };
  }

  revalidatePath("/", "layout");

  if (profile.role === "author") {
    redirect(getSafePostLoginPath(parsed.data.next) ?? "/author");
  }

  redirect("/");
}

export async function logoutAction() {
  const client = await createClient();
  await client.auth.signOut({ scope: "local" });
  revalidatePath("/", "layout");
  redirect("/");
}
