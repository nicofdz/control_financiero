import { LoginForm } from "@/components/login-form";
import { SetupRequiredCard } from "@/components/setup-required";
import { isSupabaseConfigured } from "@/lib/supabase/config";

export default function LoginPage() {
  if (!isSupabaseConfigured()) {
    return <SetupRequiredCard />;
  }

  return <LoginForm />;
}
