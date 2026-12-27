import { redirect } from "next/navigation";
import { FORMER_ACCOUNTS_URL, workspaceEnabled } from "@/lib/config/deployment";
import { createClient } from "@/lib/supabase/server";

export default async function AuthCallbackPage({
  searchParams,
}: {
  searchParams: Promise<{ code?: string }>;
}) {
  if (!workspaceEnabled()) redirect(FORMER_ACCOUNTS_URL);
  const { code } = await searchParams;

  if (code) {
    const supabase = await createClient();
    await supabase.auth.exchangeCodeForSession(code);
  }

  // URL to redirect to after sign up process completes
  redirect("/dashboard");
}
