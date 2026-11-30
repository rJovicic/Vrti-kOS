# Architecture Decision Records

Format: lightweight MADR. Status lifecycle: `Proposed` → `Accepted` / `Rejected` → `Superseded by ADR-XXXX`.
Only the owner moves an ADR to **Accepted**. An accepted ADR is changed only by a new ADR that supersedes it.

| ADR | Title | Status |
|---|---|---|
| [0001](0001-record-architecture-decisions.md) | Record architecture decisions | Accepted |
| [0002](0002-modular-monolith-monorepo.md) | Modular monolith in a pnpm + Turborepo monorepo | Proposed |
| [0003](0003-backend-platform-supabase-eu.md) | Supabase (EU region) as backend platform | Proposed |
| [0004](0004-multi-tenancy-rls.md) | Shared-schema multi-tenancy enforced by RLS | Proposed |
| [0005](0005-authorization-model.md) | Authorization: org-scoped roles + relationship checks in Postgres | Proposed |
| [0006](0006-client-applications.md) | Client apps: one Expo app + Next.js admin; hosting of admin (Phase 3 addendum) | Proposed |
| [0007](0007-push-and-third-party-processors.md) | Push notifications, email and error monitoring providers | Proposed |
| [0008](0008-authentication-methods.md) | Authentication methods and account onboarding | Proposed; password policy (all users, no passwords) accepted 2026-11-11, implemented locally |
| [0009](0009-local-demo-environment.md) | Local demo and development environment | Accepted for the local demo (D-20) |
| [0010](0010-transactional-email-provider.md) | Transactional email provider | Proposed |
| [0011](0011-media-and-storage.md) | Media and Storage design | Proposed |
| [0012](0012-offline-attendance.md) | Offline-tolerant attendance recording | Accepted for the local demo (D-20) |
| [0013](0013-backup-and-restore.md) | Backup and restore | Proposed |
| [0014](0014-database-authorization-implementation.md) | Database authorization implementation pattern | Accepted for the local demo (D-20) |
| [0015](0015-client-stack.md) | Client application stack and state management | Accepted for the local demo (D-20) |
| [0016](0016-toolchain-versions.md) | Toolchain versions: TypeScript 6, pnpm 12 via Corepack, Expo SDK 58 | Accepted for the local demo (D-23) |
| [0018](0018-hosted-configuration-as-code.md) | Hosted Supabase configuration as code (staging) | **Accepted** for staging 2026-11-25; production after D-3 |
| [0019](0019-session-policy.md) | Session lifetime and inactivity limits per role (SR-SESS-04 option B) | **Accepted** for the pilot 2026-11-26; applied to staging 2026-11-26 |
| [0017](0017-invitation-and-sign-in-flow.md) | Invitation and sign-in flow (code-only e-mail, invitation bound to a verified address) | **Accepted** 2026-11-12 (D-26, incl. amendments for suspension and the invitation limit) |
| [0020](0020-staging-demo-sign-in.md) | Staging-only demo sign-in (e-mail only) for synthetic seed accounts | **Accepted for staging only** 2026-11-30; removed before the pilot (R-66) |

Template: copy `template.md`.
