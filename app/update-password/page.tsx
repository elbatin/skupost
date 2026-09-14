import { UpdatePasswordForm } from "@/app/update-password/UpdatePasswordForm";
import { PageShell } from "@/components/PageShell";

export default function UpdatePasswordPage() {
  return (
    <PageShell className="items-center justify-center">
      <UpdatePasswordForm />
    </PageShell>
  );
}
