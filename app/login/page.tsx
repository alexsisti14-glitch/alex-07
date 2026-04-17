import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { signInWithMagicLink } from "./actions";

export default function LoginPage() {
  return (
    <div className="min-h-screen flex items-center justify-center p-4 bg-muted/30">
      <Card className="w-full max-w-sm">
        <CardHeader>
          <CardTitle>alex-07</CardTitle>
          <CardDescription>GHL Command Center</CardDescription>
        </CardHeader>
        <CardContent>
          <form action={signInWithMagicLink} className="flex flex-col gap-3">
            <input
              name="email"
              type="email"
              required
              placeholder="email@azienda.it"
              className="border border-border rounded px-3 py-2 text-sm"
            />
            <Button type="submit">Invia magic link</Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
