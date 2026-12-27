# Demian API surface guide

Reference source: [`eb99484`](https://github.com/Parsa-Emami/Demian/tree/eb9948405a657b4149c2b9d79c7f7585d686659a). This guide is a route and responsibility map, not an exhaustive OpenAPI schema or a public base URL. Consult [the registered routes](../../routes/api.php), [web route source](../../routes/web.php) and the referenced controllers/request validators for exact inputs and responses.

## Environments

- **GitHub Pages:** static practice only. The public practice URL is not an API hostname; avoid using it for the routes below.
- **Legacy Laravel:** Laravel registers `routes/api.php` with the `/api` prefix. The global web/API middleware checks the legacy origin, and the arcade group applies payload limits and throttling. Whether functionality is available depends on the approved environment, configuration and operation.
- **Tenant-native fixtures:** [bootstrap](../../bootstrap/app.php) registers the dedicated gateway only in the testing environment; the [gateway](../../app/Http/Tenancy/NativeRuntimeGateway.php) also checks fixture flags and the origin boundary. It has distinct player/staff operation allowlists and never makes this a public supported API.

## Laravel arcade map

| Method and path | Access in source | Responsibility and boundary |
| --- | --- | --- |
| `GET /up` | Framework probe | Laravel bootstrap only, not schema, cache or release acceptance. |
| `GET /api/v1/arcade/health` | No player credential; origin/throttle still apply | [Read-only readiness](../../app/Http/Controllers/Api/V1/ArcadeHealthController.php) checks arcade schema/cache; JSON `status` and `release`; `503` on unavailable dependency, without infrastructure details. |
| `GET /api/v1/arcade/rules`, `/api/v1/arcade/games`, `/api/v1/arcade/competition/weekly` | No player credential | Retrieve rules, catalog and week/time-window state before presenting ranked flow. A visible catalog does not enable official competition. |
| `POST /api/v1/arcade/players`, `/api/v1/arcade/players/login`, `/api/v1/arcade/players/recover` | Public entry, restricted by route-specific throttle and controller checks | Establish/recover player identity. Protect issuance responses, don't log or persist credentials in public evidence, and don't assume the configured OTP provider is deployed. |
| `GET /api/v1/arcade/player`, `/api/v1/arcade/player/identity`, `/api/v1/arcade/player/coupons` | Current legacy player bearer | Private player state and wallet. Wallet reads don't let players grant or redeem coupons. |
| `POST /api/v1/arcade/runs`, `/api/v1/arcade/runs/{run}/complete` | Current player bearer; start requires legal acknowledgement; completion checks eligible owned run | Dino Run: server seed, versioned rules, replay and verified result. See [start validator](../../app/Http/Requests/StartArcadeRunRequest.php) and [complete validator](../../app/Http/Requests/CompleteArcadeRunRequest.php). |
| `POST /api/v1/arcade/turn-runs`, `/api/v1/arcade/turn-runs/{run}/complete` | Current player bearer; start requires legal acknowledgement; game must be supported | Separate game-specific verifier and proof formats. Do not assume every practice game can submit an official score. See the [turn controller](../../app/Http/Controllers/Api/V1/ArcadeTurnRunController.php). |
| `GET /api/v1/arcade/competition/leaderboard` | No player credential | Current public weekly leaderboard projection; authenticated personal ranking lives under `/api/v1/arcade/player/competition/leaderboard`. |
| `GET /api/v1/arcade/leaderboards/dino-run` and configured game paths | No player credential | Game-specific projections. Optional throttled read protection is separate from leaderboard write safety. |
| `/cashier/…` web routes | Separate staff session, CSRF protection for writes and specific permissions | Authorized in-café lookup/redemption and operational controls; not JSON player or internet checkout endpoints. |

The separate [events route group](../../routes/api.php) is not the weekly arcade or tenant-native contract. Do not treat event sessions as a substitute for an authorized arcade run.

## Handling results

- Keep a single identity and request reference for retry of the same documented operation; don't re-submit changed proof under the same identity. Legacy Dino Run may return `409` for a semantic conflict, `410` for expiry, and `404` for an unavailable/non-owned run. Follow the actual handler contract instead of generalizing to other routes.
- Treat `401` as invalid player credentials and `422` as rejected inputs/unavailable verification according to the handler. Don't count either as a completed score. Honor throttling and do not blindly retry load-shedding or capacity errors.
- Public readiness returns `503` if dependencies are unavailable. A successful readiness response doesn't certify real-device acceptance or capacity.
- Development checks belong in an isolated local test or approved staging environment with synthetic data. This guide doesn't grant permission to post against a live endpoint. For the rollout boundary see [the architecture guide](DEM-ARCHITECTURE.md) and [release gate #117](https://github.com/Parsa-Emami/Demian/issues/117).
