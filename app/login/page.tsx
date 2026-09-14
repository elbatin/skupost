import { LoginForm } from "@/app/login/LoginForm";
import { PageShell } from "@/components/PageShell";

export default function LoginPage() {
  return (
    <PageShell className="items-center justify-center">
      <LoginForm />
    </PageShell>
  );
}
