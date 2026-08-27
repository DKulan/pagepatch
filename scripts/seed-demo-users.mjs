import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const secretKey = process.env.SUPABASE_SECRET_KEY;

if (!url || !secretKey) {
  throw new Error(
    "NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY are required",
  );
}

const accounts = [
  {
    email: process.env.DEMO_AUTHOR_EMAIL,
    password: process.env.DEMO_AUTHOR_PASSWORD,
    displayName: "Demo Author",
    role: "author",
  },
  {
    email: process.env.DEMO_VISITOR_EMAIL,
    password: process.env.DEMO_VISITOR_PASSWORD,
    displayName: "Demo Visitor",
    role: "visitor",
  },
];

for (const account of accounts) {
  if (!account.email || !account.password) {
    throw new Error(`Missing demo credentials for ${account.role}`);
  }
  if (account.password.length < 12) {
    throw new Error(`${account.role} password must contain at least 12 characters`);
  }
}

const admin = createClient(url, secretKey, {
  auth: {
    autoRefreshToken: false,
    detectSessionInUrl: false,
    persistSession: false,
  },
});

const { data: existingData, error: listError } =
  await admin.auth.admin.listUsers({ page: 1, perPage: 1000 });
if (listError) throw listError;

for (const account of accounts) {
  const existing = existingData.users.find(
    (user) => user.email?.toLowerCase() === account.email.toLowerCase(),
  );
  let userId = existing?.id;

  if (existing) {
    const { error } = await admin.auth.admin.updateUserById(existing.id, {
      password: account.password,
      email_confirm: true,
      user_metadata: { display_name: account.displayName },
    });
    if (error) throw error;
  } else {
    const { data, error } = await admin.auth.admin.createUser({
      email: account.email,
      password: account.password,
      email_confirm: true,
      user_metadata: { display_name: account.displayName },
    });
    if (error) throw error;
    userId = data.user.id;
  }

  const { error: profileError } = await admin
    .from("profiles")
    .update({ display_name: account.displayName, role: account.role })
    .eq("user_id", userId);
  if (profileError) throw profileError;

  console.log(`Seeded ${account.role}: ${account.email}`);
}
