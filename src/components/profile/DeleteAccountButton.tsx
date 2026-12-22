"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { BottomSheet } from "@/components/ui/BottomSheet";

export function DeleteAccountButton() {
  const supabase = createClient();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function deleteAccount() {
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/account", { method: "DELETE" });
      const result = await response.json() as { error?: string };
      if (!response.ok) {
        setError(result.error || "Impossibile eliminare l'account. Riprova.");
        return;
      }

      const { error: signOutError } = await supabase.auth.signOut({ scope: "local" });
      if (signOutError) console.error("Impossibile cancellare la sessione locale:", signOutError);
      router.replace("/login");
      router.refresh();
    } catch (requestError) {
      console.error("Impossibile completare la richiesta di cancellazione:", requestError);
      setError("Impossibile completare la richiesta. Controlla la connessione e riprova.");
    } finally {
      setLoading(false);
    }
  }

  return <>
    <button
      type="button"
      onClick={() => { setError(""); setOpen(true); }}
      className="w-full rounded-xl border border-destructive/30 bg-card px-4 py-3 text-sm font-extrabold text-destructive"
    >
      Elimina account
    </button>
    <BottomSheet open={open} onClose={() => !loading && setOpen(false)} title="Eliminare l’account?">
      <p className="mb-4 text-sm leading-6 text-muted">
        L’eliminazione è definitiva. Verranno eliminati anche i tragitti e le conversazioni associate, per tutti i partecipanti.
      </p>
      {error && <p role="alert" className="mb-3 rounded-xl bg-destructive/10 p-3 text-xs font-semibold text-destructive">{error}</p>}
      <div className="grid grid-cols-2 gap-2">
        <button type="button" onClick={() => setOpen(false)} disabled={loading} className="rounded-xl border border-line bg-card py-3 text-sm font-bold disabled:opacity-50">Annulla</button>
        <button type="button" onClick={deleteAccount} disabled={loading} className="rounded-xl bg-destructive py-3 text-sm font-extrabold text-white disabled:opacity-50">{loading ? "Eliminazione..." : "Elimina definitivamente"}</button>
      </div>
    </BottomSheet>
  </>;
}
