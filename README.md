# VrtićOS

Multi-tenant SaaS za vrtiće (iOS, Android, web administracija). **Lokalna demo verzija u izgradnji** —
samo sintetički podaci, nije spremno za produkciju.

## Brzi početak (lokalni demo)
Potrebno: Docker (pokrenut), Node.js 22, Corepack.

```bash
corepack enable
pnpm install
pnpm demo            # Supabase + Mailpit + migracije + sintetički seed + admin (localhost:3000) + Expo
```

- Admin: http://localhost:3000 · Mailpit: http://127.0.0.1:54324 · mobilno: Expo Go (QR kod u terminalu)
- Prije prezentacije: `pnpm demo:reset` (vraća sintetički scenarij); provjera ponovljivosti: `pnpm demo:verify` · skripta: [docs/product/demo-script.md](docs/product/demo-script.md)
- Testovi: `pnpm lint && pnpm typecheck && pnpm test && pnpm db:test`
- Detalji i rješavanje problema: [docs/architecture/local-development.md](docs/architecture/local-development.md)

## Staging (samo izmišljeni podaci)
- Mobilni web pregled: https://mobile-web-staging-ba0c5e13.up.railway.app — demo prijava samo e-adresom demo računa
  ([ADR-0020](docs/decisions/0020-staging-demo-sign-in.md); vodič: [docs/product/iphone-demo-test-guide.md](docs/product/iphone-demo-test-guide.md))
- Admin: https://admin-staging-7d208881.up.railway.app (kod iz e-pošte + TOTP)

## Dokumentacija
[docs/README.md](docs/README.md) · Status: [docs/phase-status.md](docs/phase-status.md) · Dizajn: [DESIGN.md](DESIGN.md) ·
Prototip: [design/prototype/](design/prototype/)
