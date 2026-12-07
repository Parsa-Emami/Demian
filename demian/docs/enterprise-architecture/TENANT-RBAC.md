# DEA-12 — Tenant-aware RBAC

Server-side policy and transactional administrative adapter, not registered in routes. Fresh staff bearer authentication on every operation; use actor tenant from verified session and resolve target with scoped repository, never caller-selected tenant. Read/write on same transaction as authorization and success audit. Missing and foreign targets deny generically. Explicit seven permission values, six tenant operations; platform.manage never granted to tenant identities. Internal Scope::platform is an intent used by trusted provisioning code, not an authenticated platform role; actual platform identity and privilege control remain DEA-17. No unrestricted generic resource access.

| Operation | Owner | Admin | Manager | Cashier |
|---|---|---|---|---|
| tenant.read | own tenant | own tenant | deny | deny |
| branch.read | own tenant | own tenant | own branch | own branch |
| branch.transition | own tenant | own tenant | deny | deny |
| membership.read | own tenant | own tenant | self or own-branch cashier | own membership |
| membership.invite / transition | other staff in own tenant, all roles | other staff manager/cashier only | other staff cashier in own branch | deny |
| platform.manage | deny | deny | deny | deny |

Target role and branch are validated from actual persisted record for updates, typed invitation for creation. Actor may not mutate any membership of their own staff identity, including another membership. Roles remain immutable. Owner can invite another owner; no self-transfer. Owner activation requires enabled staff identity. Low-level repository guards owner removal with current tenant lock and an alternative distinct active enabled owner. Global identity disable refuses any active owner membership; first transfer/suspend that membership under the invariant, even when multiple owners exist. This conservative rule also covers suspended tenants: emergency recovery remains a separately reviewed platform operation. No bypass by changing membership through repository or disabling owner via trusted provisioner. Direct raw SQL, future identity reset and external admin workflows are not covered by these APIs. MySQL row locks + CAS; deadlock or SQLite write contention fails closed. Real simultaneous multi-connection tests still required.

Successful operations insert scoped audit row in same transaction; no token, password, contact or request body persisted. Denied attempts do not mutate resource or write success audit. Denial telemetry, retention/export and tamper-evident integrity remain DEA-51/53/54. No general proof of IDOR prevention across legacy endpoints or future resources. Existing roles, routes, game and financial data unchanged. No onboarding, production migration or endpoint enablement. New table rollback refuses populated audit data.