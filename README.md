# SaliSu

PWA full-stack in Next.js App Router per il carpooling quotidiano dei pendolari di Bari.

## 1. Configurazione locale

```bash
npm install
cp .env.example .env.local
npm run dev
```

Imposta in `.env.local`:

- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
- `NEXT_PUBLIC_APP_URL` (locale: `http://localhost:3000`; produzione: URL pubblico HTTPS)
- `SUPABASE_SERVICE_ROLE_KEY`
- `CRON_SECRET`

## 2. Supabase

1. Crea un progetto su [Supabase](https://supabase.com).
2. In **Authentication > Providers** abilita **Email**.
3. Abilita Email/Password e Magic Link/OTP nella sezione Email.
4. In **Authentication > URL Configuration** aggiungi:
   - Redirect URL locale: `http://localhost:3000/auth/callback`
   - Redirect URL Vercel: `https://<progetto>.vercel.app/auth/callback`
   - Imposta il sito principale sulle URL del progetto.
5. Esegui la migrazione iniziale:

```bash
npx supabase link --project-ref <project-ref>
npx supabase db push
```

In alternativa, incolla il contenuto di `supabase/migrations/202611220001_initial_salisu.sql` nell'SQL Editor di Supabase. Opzionalmente esegui `supabase/seed.sql`.

La migrazione crea profili, tragitti, richieste posto, conversazioni, messaggi real-time, preferiti, recensioni e prezzi carburante, con policy RLS. Per un progetto già esistente, esegui anche tutte le migrazioni successive in ordine cronologico dall'SQL Editor o con `npx supabase db push --remote --include-all`.

La migrazione `supabase/migrations/202611240001_trip_recurrence.sql` aggiunge a `trips` le colonne `direction`, `return_departure_at`, `is_recurring`, `recurrence_days`, `recurrence_until` e `recurrence_group_id`. La migrazione `supabase/migrations/202611260001_trip_lifecycle_and_feed_preferences.sql` aggiunge le preferenze delle città nel feed, archivia le chat dei viaggi completati e abilita il completamento automatico. La migrazione `supabase/migrations/202611260002_multiple_feed_zones.sql` permette di salvare più comuni aggiuntivi nel filtro del feed. La migrazione `supabase/migrations/202611260003_hourly_trip_completion.sql` abilita il completamento automatico orario in Supabase. Dopo aver applicato le migrazioni, riavvia o ricarica la cache dello schema dall'app.

La migrazione `supabase/migrations/202611240002_profile_badges.sql` assegna un numero d'iscrizione stabile, crea `user_badges` e assegna automaticamente i badge in base a recensioni, viaggi completati, richieste accettate e inviti auto completati. Applicala dopo le migrazioni precedenti.

Il traguardo CO₂ del profilo stima il contributo personale dai viaggi completati usando la distanza comunale stimata salvata nel viaggio (non il chilometraggio GPS) e il fattore Scope 1 DESNZ 2026 di 0,16591 kg CO₂e per km in auto media. Assume che ogni passeggero avrebbe percorso lo stesso tragitto in auto propria, conta anche il ritorno previsto e considera completate le richieste di passaggio solo 24 ore dopo l'ultima partenza programmata. Le soglie sono 5, 20 e 50 kg. Conducente e passeggero ricevono un credito personale, quindi i valori dei profili non vanno sommati come totale globale. Fonte: [Government conversion factors for company reporting](https://www.gov.uk/government/collections/government-conversion-factors-for-company-reporting).

## 3. Deploy su Vercel

1. Importa la repository su Vercel.
2. Configura i quattro valori dell'.env in **Settings > Environment Variables**.
3. Imposta `CRON_SECRET` con un valore casuale sicuro.
4. Effettua il deploy.
5. Il cron giornaliero di `vercel.json` chiama `/api/fuel/update` alle 06:00 UTC. Il completamento dei viaggi scaduti viene invece eseguito ogni ora da Supabase Cron; le chat restano aperte fino a 24 ore dopo l'ultima partenza prevista, anche quando una richiesta di passaggio viene accettata, poi vengono eliminate 15 giorni dopo l'archiviazione. Imposta `CRON_SECRET` su Vercel per proteggere gli endpoint cron.

Vercel Web Analytics è integrato nell'app tramite `@vercel/analytics`.
Dal dashboard Vercel abilita **Analytics** per il progetto dopo il primo deploy.

## 4. Comandi

```bash
npm run dev
npm run build
npm run start
```

L'app usa Supabase Realtime per messaggi e richieste posto. Il tema viene salvato in `localStorage`; i dati applicativi restano protetti da RLS.
