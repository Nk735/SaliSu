import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Privacy · SaliSu",
};

export default function PrivacyPage() {
  return (
    <main className="min-h-[100dvh] bg-base px-5 py-12 text-ink">
      <article className="card mx-auto max-w-2xl rounded-3xl p-6">
        <h1 className="text-2xl font-extrabold">Informativa sulla privacy</h1>
        <p className="mt-4 text-sm leading-6 text-muted">
          Testo legale non ancora disponibile. Questa pagina è un segnaposto da sostituire con un’informativa verificata prima della pubblicazione.
        </p>
      </article>
    </main>
  );
}
