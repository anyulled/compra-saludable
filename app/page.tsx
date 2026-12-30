import { redirect } from "next/navigation";
import { requireAuthorizedUser } from "../lib/supabase/server";
import { getHouseholdIdForUser } from "../lib/supabase/household";
import Dashboard from "./dashboard";

export const dynamic = "force-dynamic";

export default async function Home() {
  const session = await requireAuthorizedUser();
  if (!session) redirect("/login");
  const householdId = await getHouseholdIdForUser(session.supabase, session.user.id);
  if (!householdId) {
    return (
      <main className="storage-screen">
        <h1>El hogar compartido aún no está preparado.</h1>
        <p>La cuenta está autorizada, pero aún no se ha vinculado a un hogar en Supabase. Podéis volver a comprobarlo o cerrar sesión para entrar con otra cuenta.</p>
        <div className="storage-actions">
          <a className="secondary button-link" href="/">Comprobar de nuevo</a>
          <form action="/auth/signout" method="post" className="signout-form">
            <button className="primary" type="submit">Cerrar sesión</button>
          </form>
        </div>
      </main>
    );
  }
  return (
    <Dashboard
      email={session.user.email ?? ""}
      householdId={householdId}
    />
  );
}
