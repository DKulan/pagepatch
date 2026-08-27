import "server-only";

import { cache } from "react";

import { AuthorizationError } from "@/lib/auth/authorization-error";
import { createClient } from "@/lib/supabase/server";
import type { Database } from "@/types/database";

export type AppRole = Database["public"]["Enums"]["app_role"];

export type Viewer = {
  id: string;
  email: string;
  displayName: string;
  role: AppRole;
};

export const getViewer = cache(async (): Promise<Viewer | null> => {
  const client = await createClient();
  const {
    data: { user },
    error: userError,
  } = await client.auth.getUser();

  if (userError || !user?.email) return null;

  const { data: profile, error: profileError } = await client
    .from("profiles")
    .select("display_name, role")
    .eq("user_id", user.id)
    .single();

  if (profileError || !profile) {
    throw new Error("Authenticated user is missing an application profile", {
      cause: profileError,
    });
  }

  return {
    id: user.id,
    email: user.email,
    displayName: profile.display_name,
    role: profile.role,
  };
});

export async function requireAuthor(): Promise<Viewer & { role: "author" }> {
  const viewer = await getViewer();

  if (!viewer) throw new AuthorizationError("UNAUTHENTICATED");
  if (viewer.role !== "author") throw new AuthorizationError("FORBIDDEN");

  return viewer as Viewer & { role: "author" };
}
