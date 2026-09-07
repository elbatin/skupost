import { GenerateForm } from "@/app/generate/GenerateForm";
import { UsageLine } from "@/components/UsageLine";

export default function GeneratePage() {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-space-5 px-space-6 py-space-8">
      <div className="flex flex-col gap-space-3">
        <h1 className="font-heading text-h1 font-bold">Generate</h1>
        <UsageLine />
      </div>
      <p className="max-w-measure text-body">
        Paste a product link to fill the details, or enter them by hand.
      </p>
      <GenerateForm />
    </main>
  );
}
