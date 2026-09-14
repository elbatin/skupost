import { ResetPasswordForm } from "@/app/reset-password/ResetPasswordForm";
import { PageShell } from "@/components/PageShell";

export default function ResetPasswordPage() {
  return (
    <PageShell className="items-center justify-center">
      <ResetPasswordForm />
    </PageShell>
  );
}
