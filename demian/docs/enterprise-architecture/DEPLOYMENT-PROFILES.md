# Deployment portability policy — DEA-35 onward

All subsequent phases must preserve the existing default static build and distinguish presentation from trusted server authority. Do not require a new server dependency for practice play. Any exception needs an ADR, capability gate, tests and rollback evidence.

| Profile | Runtime | Supported scope | Prohibited claims |
|---|---|---|---|
| Static / GitHub Pages | Static HTML, JS, CSS and relative bundled assets | Offline/practice games; public, repository-tracked single brand per artifact; no server calls for branding | No DB, trusted tenant isolation, secrets, billing, ranked authority or private customer records |
| Shared hosting / cPanel | Static bundle and optional existing PHP/Laravel + MySQL deployment | Server-authenticated features only after existing provisioning and security gates | No assumption of persistent worker, Redis, Docker, SSH or process supervisor |
| Dedicated server / VPS | Same code and schema, optional external infrastructure adapters | Workers, cache, observability, scheduling and scaling after explicit configuration and tests | No mandatory microservices, Kubernetes, or production claims without measured evidence |

Brand static config: config/static-brand-profile.json (null by default). A reviewed, committed public token object produces a single artifact; no per-request tenancy on Pages, no runtime fetch, localStorage or cross-origin branding assets. Build via existing npm run build:static; relative asset paths support subpath and root deployment. The same checked-in public profile is rendered by the hosted Blade view through PublicBrandProfile and escaped Blade interpolation; invalid or missing server profile falls back to the unchanged default. Current tenant database commands/controller are testing-only and not wired to the live lobby. A hosted rollout must resolve a verified host and supply only its approved public tokens, with no shared private cache. DEA-36 adds vetted tenant media; DEA-37 host activation; DEA-41 PWA isolation. Do not put tenant credentials or private data into public profiles or exports.

Acceptance policy: preserve default behavior; validate static output and browser adapter; run existing backend SQLite/MySQL and PHP 8.4 gates; keep server-only capabilities fail closed; document hosting prerequisites and optional adapters in subsequent phase reviews. This policy is a design baseline, not certification that all earlier phases already deploy successfully on every hosting type.

DEA-36: optional media normalization needs PHP GD/fileinfo only on the authenticated backend. Bounded database storage avoids a public upload directory or object storage dependency. Static profile optionally embeds a reviewed public PNG and a closed font identifier, with no PHP or backend fetch; never publish tenant database data. Default remains null.

DEA-37: domain challenge and TLS approval use a separate, default-off diagnostic registry; the existing authoritative host mapping remains revoked. GitHub Pages single public origin and CNAME policy remain intact; cPanel/VPS DNS, virtual hosts and certificates are operator prerequisites, not application-side automatic provisioning. No background service or Redis required.

DEA-38: single reviewed public environment profile is optional for Pages/root/subpath and hosted Blade; invalid/missing profile preserves the reference world. No new service, queue, DB requirement for static play. Private tenant preview is separate; dynamic activation and visual/mobile acceptance remain gated.

DEA-39: default-off static/Blade public showcase is text-only and uses existing canonical roster; no extra images, worker, database or network requests for static presentation. Private reviewed tenant catalogs remain backend fixture only. Full playable catalog enforcement and independent human art review are not activated.

DEA-40: optional single public game availability profile filters the shell and launch UI for static/Blade. Open World retained for existing navigation. Trusted commercial and native start policy requires the existing hosted database and remains default-off/testing-only. Existing ranked proof and reward authority stay separate; no new infrastructure dependency.
