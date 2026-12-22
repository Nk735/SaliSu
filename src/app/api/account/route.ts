import { NextResponse, type NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export async function DELETE(request: NextRequest) {
  if (request.headers.get("origin") !== request.nextUrl.origin) {
    return NextResponse.json({ error: "Richiesta non valida." }, { status: 403 });
  }

  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError) {
    console.error("Impossibile verificare l'utente per la cancellazione account:", authError);
    return NextResponse.json({ error: "Impossibile verificare la sessione." }, { status: 401 });
  }
  if (!user) {
    return NextResponse.json({ error: "Accedi di nuovo per eliminare l'account." }, { status: 401 });
  }

  const admin = createAdminClient();
  const { error } = await admin.auth.admin.deleteUser(user.id);
  if (error) {
    console.error("Impossibile eliminare l'account:", error);
    return NextResponse.json({ error: "Impossibile eliminare l'account. Riprova più tardi." }, { status: 500 });
  }

  return NextResponse.json({ success: true });
}
