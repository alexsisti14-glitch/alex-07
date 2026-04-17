# alex-07 · GHL Command Center

App web custom sopra **GoHighLevel** per dare al team (sales + delivery)
visibilità operativa che GHL non offre nativamente:

- **Dashboard 360° per cliente** — contatto + deal + task + health score
- **Alert opportunità stagnanti** — deal fermi oltre una soglia in una stage
- **Assegnazione e bilanciamento task** — round-robin + capacity per utente
- **Reportistica utilizzo risorse** — throughput, SLA, pipeline per persona

GHL è la source of truth: l'app legge/scrive via **API v2** con un
*Private Integration Token* e mantiene un mirror in Postgres (Supabase)
per query veloci e reattività via webhooks.

## Stack

Next.js 15 (App Router) · TypeScript · Tailwind · Drizzle ORM · Supabase
(Postgres + Auth) · Resend · Recharts · Vercel.

## Setup

### 1. Prerequisiti
- Account Supabase (per DB + auth)
- Sub-account GoHighLevel con **Private Integration Token** (Settings →
  Private Integrations). Concedi gli scope: `contacts.readonly/write`,
  `opportunities.readonly/write`, `opportunities/pipeline.readonly`,
  `users.readonly`, `tasks.readonly/write`, `locations.readonly`.
- Account Resend per email (opzionale)

### 2. Variabili ambiente
Copia `.env.example` in `.env.local` e compila.

### 3. Installazione
```bash
pnpm install
pnpm db:push        # crea le tabelle su Supabase
pnpm dev
```

Apri <http://localhost:3000> → verrà fatto il redirect a `/login`.

### 4. Bootstrap dati
1. Accedi e vai su **/setup**.
2. Clicca **Esegui bootstrap** — scarica utenti, pipeline, contatti,
   opportunità, task dal sub-account GHL.
3. Imposta le **soglie di stagnazione** per ogni pipeline/stage.
4. Imposta la **capacità** (task/deal/SLA) di ogni utente.

### 5. Webhook GHL (realtime)
In GHL → Settings → Webhooks, registra l'URL:

```
https://<your-domain>/api/webhooks/ghl
```

con header custom `x-ghl-signature: <GHL_WEBHOOK_SECRET>`. Iscriviti agli
eventi: `ContactCreate/Update`, `OpportunityCreate/Update/StatusUpdate`,
`OpportunityStageChange`, `TaskCreate/Update/Complete`.

### 6. Cron Vercel
Configurati in `vercel.json`:
- `/api/cron/sync` ogni 15 min — reconciliation incrementale
- `/api/cron/stagnation` ogni 30 min — scan + alert

Vercel invia `Authorization: Bearer $CRON_SECRET`.

## Architettura

```
app/
  (dashboard)/         # UI con middleware auth
    page.tsx           # Overview
    clients/[id]/      # Dashboard 360° per cliente
    opportunities/     # Lista + filtro stagnanti
    tasks/             # Board kanban con assegnazione
    reports/utilization/
    alerts/
    setup/
  api/
    webhooks/ghl/      # Ingress webhook (idempotent)
    cron/sync/         # Reconciliation incrementale
    cron/stagnation/   # Detector + email alert
    reports/utilization.csv/
  login/
lib/
  ghl/                 # Client API + tipi + wrappers per entità
  sync/                # Bootstrap + upsert con history tracking
  rules/               # stagnation, assignment, health score
  reports/             # Utilization aggregate + CSV
  notifications/       # Resend wrapper
  auth/                # Supabase + cron secret
  db/                  # Drizzle schema + client
components/
middleware.ts          # Gate tutte le route non-API
vercel.json            # Cron schedule
```

## Test end-to-end

1. `pnpm dev`, login via magic link.
2. `/setup` → bootstrap.
3. Verifica **Overview**: workload, stagnant count, pipeline value.
4. Apri un cliente → controlla health score e timeline deal/task.
5. Imposta soglia stagnazione = 1 giorno su una stage, poi:
   ```
   curl -H "Authorization: Bearer $CRON_SECRET" \
     http://localhost:3000/api/cron/stagnation
   ```
   Verifica alert in `/alerts` + email.
6. Da `/tasks` riassegna manualmente un task → verifica su GHL.
7. `/reports/utilization` → cambia window → export CSV.
