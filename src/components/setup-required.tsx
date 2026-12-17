import { Database, KeyRound, Terminal } from "lucide-react";

export function SetupRequiredCard() {
  return (
    <main className="mx-auto flex min-h-screen max-w-lg flex-col justify-center px-5 py-10">
      <div className="rounded-3xl border border-amber-500/30 bg-slate-900/90 p-6 shadow-2xl">
        <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-amber-500/30 bg-amber-500/10 px-3 py-1 text-xs font-medium text-amber-300">
          <Database className="h-3.5 w-3.5" />
          Falta conectar Supabase
        </div>

        <h1 className="text-2xl font-bold tracking-tight text-white">
          Configura tus credenciales de Supabase
        </h1>
        <p className="mt-2 text-sm text-slate-400">
          La aplicación ya está lista, pero todavía no encuentra tus variables
          de entorno de Supabase.
        </p>

        <ol className="mt-5 space-y-3 text-sm text-slate-300">
          <li className="flex gap-3 rounded-2xl border border-slate-800 bg-slate-950/70 p-3.5">
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-emerald-500/20 text-xs font-bold text-emerald-300">
              1
            </span>
            <div>
              <p className="font-medium text-white">Crea un proyecto gratis en Supabase</p>
              <p className="mt-0.5 text-xs text-slate-400">
                Abre el SQL Editor en Supabase y ejecuta el archivo{" "}
                <code className="rounded bg-slate-800 px-1.5 py-0.5 text-emerald-300">
                  supabase/schema.sql
                </code>
                .
              </p>
            </div>
          </li>

          <li className="flex gap-3 rounded-2xl border border-slate-800 bg-slate-950/70 p-3.5">
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-emerald-500/20 text-xs font-bold text-emerald-300">
              2
            </span>
            <div>
              <p className="flex items-center gap-1.5 font-medium text-white">
                <KeyRound className="h-3.5 w-3.5 text-emerald-400" />
                Crea el archivo .env.local
              </p>
              <p className="mt-0.5 text-xs text-slate-400">
                Copia <code className="rounded bg-slate-800 px-1 py-0.5">.env.example</code> a{" "}
                <code className="rounded bg-slate-800 px-1 py-0.5">.env.local</code> y pega tu{" "}
                <code className="text-slate-200">NEXT_PUBLIC_SUPABASE_URL</code> y{" "}
                <code className="text-slate-200">NEXT_PUBLIC_SUPABASE_ANON_KEY</code>.
              </p>
            </div>
          </li>

          <li className="flex gap-3 rounded-2xl border border-slate-800 bg-slate-950/70 p-3.5">
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-emerald-500/20 text-xs font-bold text-emerald-300">
              3
            </span>
            <div>
              <p className="flex items-center gap-1.5 font-medium text-white">
                <Terminal className="h-3.5 w-3.5 text-emerald-400" />
                Reinicia el servidor
              </p>
              <p className="mt-0.5 text-xs text-slate-400">
                Ejecuta <code className="rounded bg-slate-800 px-1.5 py-0.5">npm run dev</code>{" "}
                (o agrega las mismas variables en Vercel al desplegar).
              </p>
            </div>
          </li>
        </ol>
      </div>
    </main>
  );
}
