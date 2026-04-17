import Link from "next/link";
import { desc } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export const dynamic = "force-dynamic";

export default async function ClientsPage() {
  const contacts = await db
    .select()
    .from(schema.ghlContacts)
    .orderBy(desc(schema.ghlContacts.lastActivityAt))
    .limit(100);

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="text-2xl font-semibold">Clienti</h1>
        <p className="text-sm text-muted-foreground">
          {contacts.length} contatti · ordinati per ultima attività
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Ultimi attivi</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <table className="w-full text-sm">
            <thead className="text-left bg-muted/50">
              <tr>
                <th className="px-4 py-2 font-medium">Nome</th>
                <th className="px-4 py-2 font-medium">Email</th>
                <th className="px-4 py-2 font-medium">Azienda</th>
                <th className="px-4 py-2 font-medium">Ultima attività</th>
              </tr>
            </thead>
            <tbody>
              {contacts.map((c) => (
                <tr key={c.id} className="border-t border-border hover:bg-muted/40">
                  <td className="px-4 py-2">
                    <Link href={`/clients/${c.id}`} className="font-medium hover:underline">
                      {[c.firstName, c.lastName].filter(Boolean).join(" ") || c.email || c.id}
                    </Link>
                  </td>
                  <td className="px-4 py-2 text-muted-foreground">{c.email ?? "—"}</td>
                  <td className="px-4 py-2 text-muted-foreground">{c.companyName ?? "—"}</td>
                  <td className="px-4 py-2 text-muted-foreground">
                    {c.lastActivityAt ? new Date(c.lastActivityAt).toLocaleDateString("it-IT") : "—"}
                  </td>
                </tr>
              ))}
              {contacts.length === 0 && (
                <tr>
                  <td colSpan={4} className="px-4 py-8 text-center text-muted-foreground">
                    Nessun contatto sincronizzato.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  );
}
