import { LoginForm } from "@/app/login/LoginForm";

export default function LoginPage() {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-space-6 px-space-6 py-space-8">
      <h1 className="font-heading text-h1 font-bold">Log in</h1>
      <p className="max-w-measure text-body">
        Sign in or create an account to keep your generations.
      </p>
      <LoginForm />
    </main>
  );
}
