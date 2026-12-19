# Control Monetario (CLP)

Aplicación web PWA mobile-first para controlar gastos diarios en pesos chilenos (**CLP**), organizada en **ciclos de pago del día 19 al 18** (`America/Santiago`), con protección de ahorro, radar de gastos hormiga, histórico con promedios e importador de cartolas bancarias Excel/CSV.

## Stack

- **Next.js 16.5** (App Router, `cacheComponents`, `partialPrefetching`, `proxy.ts`)
- **React 19** (`useOptimistic`, `useTransition`)
- **Tailwind CSS 4** (`@tailwindcss/turbopack`)
- **Supabase** (Auth con `getClaims()` local + PostgreSQL con Row Level Security endurecida)
- **SheetJS (`xlsx`)** para lectura 100% client-side de cartolas `.xls` / `.xlsx` / `.csv`

## Configuración local

1. **Instala dependencias:**
   ```bash
   npm install
   ```
2. **Aplica el esquema en Supabase:**
   Abre el SQL Editor de tu proyecto en Supabase y ejecuta [supabase/schema.sql](./supabase/schema.sql).
3. **Configura tus variables de entorno:**
   ```bash
   cp .env.example .env.local
   ```
   Completa `NEXT_PUBLIC_SUPABASE_URL` y `NEXT_PUBLIC_SUPABASE_ANON_KEY` (o usa `vercel env pull .env.local`).
4. **Inicia el servidor de desarrollo:**
   ```bash
   npm run dev
   ```

## Scripts disponibles

- `npm run dev` — servidor de desarrollo en `http://localhost:3000`
- `npm run build` — build de producción
- `npm run start` — ejecuta el build de producción
- `npm run lint` — análisis estático con ESLint
- `npm test` — ejecuta pruebas unitarias de la lógica de dominio (`chile-time`, `finance`, `history`, `cartola-parser`)

## Despliegue en Vercel

1. Conecta el repositorio en Vercel.
2. Configura `NEXT_PUBLIC_SUPABASE_URL` y `NEXT_PUBLIC_SUPABASE_ANON_KEY` en Production y Preview.
3. En Supabase Auth (`URL Configuration`), agrega la URL de producción y `/auth/callback` como Redirect URL.
