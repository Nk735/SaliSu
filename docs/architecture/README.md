# Architettura applicativa SaliSu

## Scopo e confini

SaliSu è una PWA Next.js per il carpooling dei pendolari di Bari. Il repository usa Next.js App Router 15.5 (lockfile: `15.5.31`), React 19, TypeScript e Supabase Auth/Postgres/Realtime. Vercel ospita l'applicazione e pianifica l'aggiornamento giornaliero dei prezzi carburante.

Questo documento descrive il codice e le migrazioni presenti nel repository, non lo stato del database remoto o della distribuzione Vercel. Le decisioni operative che dipendono da tali ambienti devono essere verificate separatamente.

## Indice

- [Vista d'insieme](#vista-dinsieme)
- [Struttura e responsabilità](#struttura-e-responsabilità)
- [Routing e sessione](#routing-e-sessione)
- [Confini Supabase](#confini-supabase)
- [Flussi applicativi](#flussi-applicativi)
- [Dati e integrazioni esterne](#dati-e-integrazioni-esterne)
- [Esecuzione pianificata](#esecuzione-pianificata)
- [Qualità e verifiche](#qualità-e-verifiche)
- [Aspetti da tenere presenti](#aspetti-da-tenere-presenti)

## Vista d'insieme

```mermaid
flowchart LR
    Browser[Browser / PWA] --> Next[Next.js App Router]
    Next --> Auth[Supabase Auth]
    Next --> PostgREST[Supabase Data API]
    Next --> RPC[PostgreSQL RPC / trigger]
    Browser <-->|Realtime: messages, trip_requests| Realtime[Supabase Realtime]
    PostgREST --> DB[(PostgreSQL + RLS)]
    RPC --> DB
    VercelCron[Vercel Cron giornaliero] --> FuelAPI[/api/fuel/update]
    FuelAPI --> MIMIT[Osservaprezzi MIMIT]
    FuelAPI --> Admin[Supabase service role]
    Admin --> DB
    PgCron[pg_cron nel database] --> Completion[complete_expired_trips]
    Completion --> DB
```

Il client browser usa la publishable key e la sessione Auth; le letture/scritture ordinarie sono soggette a RLS. La service role è confinata al client server-side e agli endpoint che richiedono operazioni amministrative.

## Struttura e responsabilità

| Area | Responsabilità / riferimenti |
|---|---|
| `src/app/` | Route App Router: landing, login/registrazione, onboarding, home, chat, profilo e route API. |
| `src/components/` | UI e flussi client: creazione viaggi, profilo, chat, recensioni, feed e shell mobile. |
| `src/lib/supabase/` | Client browser, server, middleware e admin. |
| `src/lib/realtime/` | Hook Realtime per messaggi e richieste. |
| `src/lib/trips/` | Regole di scadenza, raggruppamento e presentazione delle tratte. |
| `src/lib/pricing/` | Distanze comunali e calcolo indicativo del contributo carburante. |
| `src/types/` | Modelli applicativi e dichiarazioni TypeScript per lo schema Supabase. |
| `supabase/migrations/` | Evoluzione SQL di schema, policy, RPC e trigger. |
| `public/`, `src/app/manifest.ts` | Asset PWA, service worker e manifest. |

I file di riferimento per i client sono [`client.ts`](../../src/lib/supabase/client.ts#L1), [`server.ts`](../../src/lib/supabase/server.ts#L1), [`middleware.ts`](../../src/lib/supabase/middleware.ts#L1) e [`admin.ts`](../../src/lib/supabase/admin.ts#L1).

## Routing e sessione

| Route / gruppo | Comportamento |
|---|---|
| `/` | Landing pubblica; se arriva un `code` di Auth, reindirizza al callback. |
| `/login`, `/register`, `/forgot-password`, `/reset-password` | Form Supabase Auth nel gruppo `(auth)`. |
| `/auth/callback` | Scambia il code per una sessione e valida `next` come percorso relativo same-origin prima di reindirizzare. |
| `/onboarding` | Richiede un utente autenticato; salva il profilo iniziale e indirizza a `/home`. |
| `(app)` | Il layout chiama `requireProfile`: sessione richiesta e onboarding obbligatorio. Comprende home, chat, profilo e compagni. |
| `/api/account` | `DELETE` dell'account autenticato tramite Admin API, con controllo dell'origin. |
| `/api/fuel/update` | `GET` protetta da `Authorization: Bearer <CRON_SECRET>`; aggiorna i prezzi tramite service role. |
| `/api/trips/complete-expired` | `GET` protetta dallo stesso schema Bearer; invoca la RPC di completamento tramite service role. |

Il middleware aggiorna la sessione e reindirizza gli utenti non autenticati dalle route protette; le route cron e Auth sono escluse da quel redirect. Un utente già autenticato può restare su `/reset-password`, mentre le altre pagine Auth lo reindirizzano a `/home`. L'helper `requireProfile` è il controllo server-side aggiuntivo per il gruppo app: [`middleware.ts`](../../src/lib/supabase/middleware.ts#L7), [`requireProfile.ts`](../../src/lib/auth/requireProfile.ts#L5), [layout app](../../src/app/%28app%29/layout.tsx#L1) e [callback](../../src/app/auth/callback/route.ts#L5).

## Confini Supabase

| Client | Dove | Identità/credenziale | Uso |
|---|---|---|---|
| Browser | `createBrowserClient` da `@supabase/ssr` | URL + publishable key pubblica | Auth e accesso dati dalle UI; RLS è il controllo di autorizzazione. |
| Server | `createServerClient` da `@supabase/ssr` con cookie Next.js | URL + publishable key pubblica | Letture server e controllo sessione. |
| Middleware/callback | `createServerClient` con cookie della request/response | URL + publishable key pubblica | Refresh sessione e scambio del code di Auth. |
| Admin | `createClient` da `@supabase/supabase-js` | URL + service-role key server-only | Cancellazione account, aggiornamento prezzi e cron API. |

Non spostare la service-role key in componenti client. Nel codice i client hanno fallback locali per configurazione di sviluppo; tali fallback non sono credenziali di produzione.

### Autenticazione e onboarding

La registrazione usa `signUp` con `full_name` nei metadati; un trigger SQL crea il profilo e il callback finalizza la sessione. L'onboarding aggiorna destinazione e comune di partenza. Login con password e link OTP, recupero e cambio password usano Supabase Auth dal browser.

```mermaid
sequenceDiagram
    actor Utente
    participant UI as AuthForm
    participant Auth as Supabase Auth
    participant DB as PostgreSQL
    participant Callback as /auth/callback
    participant Onboarding as /onboarding

    Utente->>UI: Registrazione
    UI->>Auth: signUp(email, password, full_name)
    Auth->>DB: INSERT auth.users
    DB->>DB: trigger crea profiles
    Auth-->>Utente: Email di conferma
    Utente->>Callback: apre link con code
    Callback->>Auth: exchangeCodeForSession(code)
    Auth-->>Callback: sessione
    Callback-->>Onboarding: redirect same-origin
    Utente->>Onboarding: completa profilo
    Onboarding->>DB: upsert profiles
```

Riferimenti: [`AuthForm`](../../src/components/auth/AuthForm.tsx#L10), [trigger iniziale](../../supabase/migrations/202611220001_initial_salisu.sql#L104), [`OnboardingForm`](../../src/components/onboarding/OnboardingForm.tsx#L10).

## Flussi applicativi

### Feed e pubblicazione viaggi

La home legge profilo e viaggi attivi, applica filtri di destinazione/comune e carica gli stati di prenotazione, invito e recensioni. La creazione del viaggio legge le preferenze utente e il prezzo carburante, calcola la distanza localmente e inserisce una o più righe in `trips`. Una serie condivide `recurrence_group_id`; ogni occorrenza è una riga distinta.

```mermaid
sequenceDiagram
    actor Utente
    participant Sheet as CreateTripSheet
    participant Local as Dataset comuni / distanze
    participant DB as Supabase Data API

    Utente->>Sheet: Seleziona comune, destinazione e orari
    Sheet->>Local: Calcola distanza indicativa
    Local-->>Sheet: km oppure nessun dato
    Sheet->>DB: Legge profilo e fuel_prices
    Utente->>Sheet: Pubblica viaggio
    Sheet->>DB: INSERT trips (una riga per occorrenza)
    DB-->>Sheet: Esito
    Sheet-->>Utente: Conferma o errore
```

Il feed e la creazione sono in [`home/page.tsx`](../../src/app/%28app%29/home/page.tsx#L58) e [`CreateTripSheet.tsx`](../../src/components/trips/CreateTripSheet.tsx#L10). L'inserimento diretto in `trips` resta soggetto alla policy RLS del conducente.

### Prenotazioni, serie ricorrenti e inviti

Per un'offerta singola si invoca `request_trip_seat`; per una serie, `request_trip_series`. Il conducente accetta/rifiuta dalla chat o dal profilo con le RPC corrispondenti. Per gli annunci di ricerca di passaggio, un altro utente invia un `car_invite`, poi l'autore dell'annuncio lo accetta o lo rifiuta. Le regole di autorizzazione e disponibilità sono implementate nelle funzioni SQL; non considerare i controlli UI come unica protezione.

Riferimenti: [`TripCard`](../../src/components/trips/TripCard.tsx#L33), [`MyTrips`](../../src/components/profile/MyTrips.tsx#L17), [RPC finali](../../supabase/migrations/20261222172000_phase2_booking_series.sql#L1).

### Chat e Realtime

La conversazione è legata a un viaggio quando viene creata da una RPC. `useMessages` carica i messaggi e ascolta gli eventi `INSERT`. Un hook `useTripRequests` per ascoltare le modifiche alle richieste è definito, ma non risultano call site nel sorgente. Le sole tabelle aggiunte alla publication nelle migrazioni sono `messages` e `trip_requests`. Lo stato di lettura viene registrato con `mark_conversation_read`, mentre le viste SQL alimentano anteprima e conteggio non letti.

```mermaid
sequenceDiagram
    actor Partecipante
    participant Chat as ConversationPage
    participant DB as Supabase
    participant RT as Realtime
    participant Lista as Lista chat

    Partecipante->>Chat: Invia testo/link Maps
    Chat->>DB: INSERT messages
    DB-->>RT: evento INSERT
    RT-->>Chat: messaggio della conversazione
    Chat->>DB: mark_conversation_read(conversation_id)
    DB->>DB: upsert conversation_reads
    Lista->>DB: leggi latest_messages e unread_counts
```

Riferimenti: [`useMessages`](../../src/lib/realtime/useMessages.ts#L20), [`useTripRequests`](../../src/lib/realtime/useTripRequests.ts#L5), [`ConversationPage`](../../src/app/%28app%29/chat/%5BconversationId%5D/page.tsx#L61), [publication Realtime](../../supabase/migrations/202611220001_initial_salisu.sql#L149), [viste chat](../../supabase/migrations/20261222174000_phase4_chat_preview_views.sql#L1).

## Dati e integrazioni esterne

- **Comuni e distanze:** l'autocomplete filtra un elenco locale importato dal pacchetto `comuni-json`; le coordinate sono statiche e il calcolo usa una distanza in linea d'aria moltiplicata per un fattore approssimativo. Alcuni comuni hanno distanze statiche dedicate. Non è presente una richiesta di geocoding per ogni carattere digitato; il componente usa soltanto il dataset locale. La UI attribuisce le coordinate a GeoNames e indica CC BY 4.0. Riferimenti: [`ZoneAutocomplete`](../../src/components/ui/ZoneAutocomplete.tsx#L1), [`pugliaMunicipalities.ts`](../../src/lib/pugliaMunicipalities.ts#L1), [`distances.ts`](../../src/lib/pricing/distances.ts#L1).
- **Contributo carburante:** stima per persona: `(km / consumo_km_l × prezzo_litro) / (posti + conducente)`; l'andata e ritorno raddoppia la stima di tratta singola. Il valore è indicativo, non è un pagamento. Riferimento: [`calculatePrice.ts`](../../src/lib/pricing/calculatePrice.ts#L1).
- **Prezzi:** lo scraper dell'endpoint server legge la pagina Osservaprezzi MIMIT e salva benzina e diesel; gli altri carburanti mantengono i valori seed/fallback se non aggiornati. La UI mostra il prezzo come riferimento non regionale.
- **Mappe:** l'app memorizza etichette e URL forniti dall'utente e può trasmetterli al peer tramite profilo/viaggio/messaggio. I link sono aperti verso Google Maps; non viene descritto un servizio di geocoding remoto.
- **PWA e telemetria:** il layout registra il service worker e include Vercel Analytics e Speed Insights; il manifest definisce modalità standalone e icone.

## Esecuzione pianificata

| Processo | Pianificazione/controllo | Effetto |
|---|---|---|
| Aggiornamento carburante | Vercel Cron `0 6 * * *`; endpoint rifiuta richieste senza Bearer `CRON_SECRET`. | Recupera i prezzi MIMIT e fa upsert di benzina/diesel con service role. |
| Completamento viaggi | La migrazione SQL pianifica `pg_cron` ogni ora; esiste anche `/api/trips/complete-expired`, protetta da Bearer `CRON_SECRET`. | Dopo l'ultima partenza + 24 ore, completa i viaggi, archivia le chat e purga le conversazioni archiviate da almeno 15 giorni. |

La configurazione Vercel nel repository pianifica soltanto `/api/fuel/update`; il job `pg_cron` non è verificabile senza accesso al database remoto.

Riferimenti: [cron Vercel](../../vercel.json#L1), [route prezzi](../../src/app/api/fuel/update/route.ts#L5), [migrazione cron SQL](../../supabase/migrations/202611260003_hourly_trip_completion.sql#L1), [retention chat](../../supabase/migrations/20261207113807_purge_archived_conversations.sql#L1).

## Qualità e verifiche

Gli script del progetto sono definiti in [`package.json`](../../package.json#L1): `npm run lint`, `npm test`, `npx tsc --noEmit`, `npm run build` e `npm run format:check`. La CI usa Node 20 ed esegue `npm ci`, lint, format check, test, type-check e build in [ci.yml](../../.github/workflows/ci.yml#L1). La documentazione non introduce modifiche al runtime e non richiede una build per essere verificata.

## Aspetti da tenere presenti

1. **Stato remoto non verificato:** migrazioni applicate, schema remoto, ACL, cron `pg_cron` e dati restano fuori dal perimetro di questa analisi locale.
2. **Cancellazione account:** il server elimina l'utente Auth tramite Admin API e la UI si aspetta la propagazione delle cascade. Il trigger SQL che blocca la cancellazione di viaggi con richieste/inviti può confliggere con la cascade da `profiles` per alcuni account; riprodurre il caso in un ambiente non produttivo.
3. **Distanze e carburante:** entrambe le stime sono valori di supporto, non routing stradale né prezzi garantiti. La fonte carburanti è letta con parsing HTML e va monitorata per variazioni della pagina.
4. **Dati profilo:** RLS limita le righe di `profiles` agli utenti autenticati, ma non applica policy per colonna. Verificare quali attributi (punto Maps, auto e altri dati) devono essere leggibili dagli altri utenti autenticati.
5. **Migrazioni:** questa documentazione non applica SQL e non deve essere usata come istruzione per modificare un progetto Supabase senza revisione e approvazione separate.
