# Vex

Une messagerie au look de chat IA, où c'est un humain qui répond. PWA installable, entièrement en français.

Stack : Next.js 16 (App Router, TypeScript strict), shadcn (Base UI, Tailwind v4) et Supabase.

## Démarrer

```bash
pnpm install
supabase start
cp .env.example .env.local   # puis remplir avec `supabase status -o env`
pnpm admin create-local
pnpm dev
```

Le détail est dans [`content/docs/demarrage-local.mdx`](./content/docs/demarrage-local.mdx).

## Vérifier

```bash
pnpm lint
pnpm typecheck
pnpm test      # Vitest : modules purs et Server Actions (Supabase local)
pnpm test:db   # pgTAP : RLS et schéma
```

## Documentation

Le dossier [`content/docs/`](./content/docs/) : démarrage en local, architecture, conventions de code, design system et tests.
