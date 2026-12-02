# AdvantiQ

AdvantiQ is a mobile-first field-work app prototype for technicians and
supervisors at small technical installation companies. It is for user testing,
not production use. The shared demo backend has no user authentication and
contains fictional data only.

## Features

- **Technicians:** today's jobs, planning, readiness checks, tasks, job updates,
  files and photos, parts requests, work reports, problem notes, and activity.
- **Supervisors:** job creation and editing, team assignments, planning,
  readiness and stock tracking, parts, reports, and the job logbook.
- **Installable app:** a web app manifest and app icons support installation on
  compatible devices.

## Technology and project conventions

- React, TypeScript, TanStack Start/Router, and Vite.
- Supabase provides the shared PostgreSQL database, storage, and realtime data.
- Route screens use the shared field components in `src/components/field`.
  Theme tokens are defined in `src/styles.css`.
- Data access and mutations belong in `src/data/store.ts`; shared technician
  state and realtime handling belong in `src/state/technician.tsx`.
- Database changes are versioned SQL migrations in `supabase/migrations/`.
  Screens should use the shared data/state layer rather than querying Supabase
  directly.

## Run locally

Install dependencies:

```powershell
npm install
```

Create a `.env.local` file in the project root with the Supabase project URL and
public anon key:

```dotenv
VITE_SUPABASE_URL=https://your-project-ref.supabase.co
VITE_SUPABASE_ANON_KEY=your-public-anon-key
```

Get these values from Supabase Project Settings → API. Do not commit
`.env.local`, service-role keys, database passwords, or other secrets.

Start the development server:

```powershell
npm run dev
```

## Common commands

```powershell
npm run test
npm run lint
npm run build
npm run preview
```

## Supabase and demo data

The linked demo project is `readyness-check`
(`mfalvukmboozmmrbqxwe`). To apply migrations to it:

```powershell
npx supabase login
npx supabase link --project-ref mfalvukmboozmmrbqxwe
npx supabase migration list --remote
npx supabase db push --remote --include-all
```

The pitch dataset is defined in
`supabase/migrations/20261202160000_pitch_demo_data.sql`. The supervisor
Account screen can reset the shared demo data. Resetting replaces current demo
changes with the baseline and pitch datasets.

This prototype uses permissive anonymous database access so demo devices share
the same data. Do not use real customer information or treat the app as
production-ready until authentication and authorization are implemented.
