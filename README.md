# Family Dashboard

Family Dashboard is a JavaScript Next.js App Router application with cookie-based authentication and family-scoped MongoDB APIs. Workspace lists, dashboard metrics, create forms, and status changes use those APIs; records are loaded again from MongoDB when a page is revisited.

## Requirements

- Node.js 20.9 or newer
- npm
- MongoDB Atlas or another MongoDB deployment that supports replica-set transactions

## Local setup

1. Install dependencies:

   ```sh
   npm install
   ```

2. Copy `.env.example` to `.env.local` and set:
   - `MONGODB_URI`: connection string for a **development/test** database.
   - `JWT_SECRET`: a randomly generated secret with at least 32 characters.
   - `APP_URL`: the exact origin serving the app (for local development, `http://localhost:3000`).
   - `WEATHER_LATITUDE`, `WEATHER_LONGITUDE`, and optional `WEATHER_LOCATION`: an explicitly configured weather location. Leave these unset to show the dashboard's location-not-configured state.

   Keep `.env.local` private; it is ignored by Git. Never use a production database for tests.

3. Start the development server:

   ```sh
   npm run dev
   ```

4. Open `/login` and create your first account using the registration form. Enter your name, email, and a password of at least 12 characters; the family name is optional. Successful registration creates the account, an initial family, an `OWNER` membership, and a signed-in session. Sign out and sign back in with that email and password to confirm the credentials work.

There are no seeded users or built-in test credentials. If the configured database has no users, follow the registration steps above to create a real account; do not insert a password directly into MongoDB or use a production seed account. Registration requires a MongoDB deployment that supports transactions. If registration fails, check the on-screen error, confirm `MONGODB_URI`, `JWT_SECRET`, and `APP_URL` in the private `.env.local` file, verify that the database is reachable and supports transactions, then retry. Do not share the `.env.local` contents when troubleshooting.

5. Provision indexes against the configured database:

   ```sh
   npm run db:indexes
   ```

   This is an explicit database operation. Run it with credentials for the intended environment and a database account with permission to create indexes.

## Commands

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start Next.js in development |
| `npm run build` | Create the production build |
| `npm run start` | Serve the production build |
| `npm run lint` | Run ESLint on `src` |
| `npm test` | Run unit tests |
| `npm run db:indexes` | Create declared MongoDB indexes |
| `npm run db:migrate-event-associations` | Convert legacy single-event links into `eventIds` arrays |

Production auto-indexing is disabled. Apply schema/index changes through the explicit index-provisioning command during deployment.

Event-associated records store their associations as `eventIds` arrays. Legacy `eventId` and `relatedEvent` request fields are accepted as single-event inputs, and the migration command below converts existing records in place. Review the target database and take a backup before running it; the command is explicit and is not run automatically.

## API conventions

- All endpoints are same-origin Next.js Route Handlers and use JSON.
- Mutating requests require a valid same-origin `Origin` (or non-cross-site Fetch Metadata).
- Successful responses use `{ "success": true, "message": "...", "data": ... }`; list endpoints include `page`, `limit`, `total`, `totalPages`, `hasNextPage`, and `hasPrevPage` metadata.
- Errors use `{ "success": false, "message": "...", "code": "...", "errors": [...] }` (`errors` is included for validation details). Unexpected errors do not expose database messages or stack traces.
- Protected resource endpoints require the HTTP-only session cookie and a `familyId` query parameter. A membership check is performed before family-scoped database access. IDs supplied in request bodies do not grant access.
- Collection list endpoints accept `page` (default 1), `limit` (default 20, max 100), `sortBy`, `sortOrder`, and `search` where supported. Filters are resource-specific and allowlisted; date filters use `dateFrom` and `dateTo` in ISO format.

### Routes

| Route | Methods | Notes |
| --- | --- | --- |
| `/api/auth/register` | `POST` | Creates a user, an initial family, owner membership, and session |
| `/api/auth/login` | `POST` | Starts a session |
| `/api/auth/logout` | `POST` | Revokes the current session |
| `/api/auth/me` | `GET` | Returns the current user and family memberships |
| `/api/families` | `GET`, `POST` | List or create families |
| `/api/families/:familyId` | `GET`, `PATCH` | Read or update a family; owner-only update |
| `/api/families/:familyId/members` | `GET`, `POST` | List or add existing registered users; owner-only |
| `/api/families/:familyId/members/:userId` | `DELETE` | Remove a membership; owner-only |
| `/api/family-members` | `GET`, `POST` | List or create family-member profiles |
| `/api/family-members/:id` | `GET`, `PATCH`, `DELETE` | Manage a profile; assigned profiles cannot be deleted |
| `/api/events` | `GET`, `POST` | List or create events |
| `/api/events/:eventId` | `GET`, `PATCH`, `DELETE` | Manage an event; dependent records must be removed first |
| `/api/events/:eventId/budget-summary` | `GET` | Aggregated budget and expense totals |
| `/api/events/:eventId/functions` | `GET`, `POST` | Manage event functions |
| `/api/functions` | `GET` | Family-scoped, paginated function list across events |
| `/api/events/:eventId/functions/:functionId` | `GET`, `PATCH`, `DELETE` | Manage one event function |
| `/api/events/:eventId/checklist` | `GET`, `POST` | Manage event checklist items |
| `/api/checklist` | `GET` | Family-scoped, paginated checklist across events |
| `/api/events/:eventId/checklist/:itemId` | `GET`, `PATCH`, `DELETE` | Manage one checklist item |
| `/api/events/:eventId/schedule` | `GET`, `POST` | Manage event schedule items |
| `/api/schedule` | `GET` | Family-scoped, paginated schedule across events |
| `/api/events/:eventId/schedule/:itemId` | `GET`, `PATCH`, `DELETE` | Manage one schedule item |
| `/api/guests`, `/api/expenses`, `/api/vendors` | `GET`, `POST` | List or create family event records |
| `/api/guests/:id`, `/api/expenses/:id`, `/api/vendors/:id` | `GET`, `PATCH`, `DELETE` | Manage one record |
| `/api/tasks`, `/api/shopping`, `/api/reminders` | `GET`, `POST` | List or create family records |
| `/api/tasks/:id`, `/api/shopping/:id`, `/api/reminders/:id` | `GET`, `PATCH`, `DELETE` | Manage one record |
| `/api/household/:resource` | `GET`, `POST` | Family-scoped household projects, staff, assignments, attendance, materials, purchases, expenses, payments, and progress |
| `/api/household/:resource/:id` | `GET`, `PATCH`, `POST`, `DELETE` | Read/update, restore, or soft-deactivate household records |
| `/api/household/attendance/bulk` | `POST` | Record attendance for multiple assigned workers in one transaction |
| `/api/household/dashboard` | `GET` | Server-aggregated household totals with optional project/date filters |
| `/api/household/projects/:id/summary` | `GET` | Project detail, worker wages, material use, expense, payment, and progress summaries |
| `/api/weather` | `GET` | Authenticated current weather from Open-Meteo; responses are cached for 15 minutes |

Household Management is available under `/household`. Household data is stored in new collections and scoped to the authenticated family. Attendance corrections and attendance deactivation/restoration require an `OWNER` membership. Material purchase changes update tracked stock in MongoDB transactions; a replica-set deployment is required. Material purchases are the source of truth for material costs, so the aggregate project expense excludes generic `MATERIALS` expense rows to avoid counting the same purchase twice. Material purchases track paid amounts, and staff payment records are separate from project expenses and are capped at accrued attendance wages unless recorded as an advance.

The module adds indexes to the existing index provisioning command. No household production data migration is required, and no database migration or index operation is run by the application. Review the target and provision the new indexes with `npm run db:indexes` as an explicit deployment step.

Workspace listings fetch one server-side page at a time, with 10, 20, or 50 rows per page. Search, filters, event scope, and sort order are applied before counts and pagination. The Event Planning, checklist, and schedule workspaces list records across events through their family-scoped collection routes; event-nested routes remain available for event-specific CRUD. Shopping items support optional estimated and actual prices, both stored in rupees.

Collection list examples:

```text
/api/tasks?familyId=<familyId>&page=1&limit=20&status=TODO&priority=HIGH
/api/events?familyId=<familyId>&eventType=MARRIAGE&search=anniversary
/api/reminders?familyId=<familyId>&period=UPCOMING
```

Only registered users can be added to a family; invitation delivery is not included. Reminders are stored and queried but do not send notifications.

The browser obtains the active family from `/api/auth/me` and includes its ID on family resource requests. The server independently checks membership and scopes reads and writes to that family. Dashboard amounts and workspace monetary fields are displayed as INR; numeric API amounts are treated as rupees, without exchange-rate conversion.

The family model does not currently store a location. Configure the `WEATHER_*` environment values for the location the family wants to use; the server requests current conditions from Open-Meteo and never exposes provider credentials to the browser. Weather remains explicitly unavailable until coordinates are configured and does not fall back to an assumed city.

## Security and deployment notes

- Sessions are signed JWTs backed by revocable database records and stored in HTTP-only, SameSite=Lax cookies. Cookies are marked Secure in production.
- Registration and login are rate limited using MongoDB-backed counters.
- Configure the production reverse proxy to set `x-real-ip` or `x-forwarded-for` itself and strip client-supplied values. The rate limiter hashes the selected IP header; it must not be trusted if clients can spoof it.
- Use TLS, restrictive MongoDB network access, least-privilege database credentials, backups, and a strong secret manager for production values.
- Registration uses a MongoDB transaction, so the database must support transactions (Atlas or a replica set).
- The application has not been validated against a live Atlas deployment in this environment. Configure a non-production database and run API integration tests before launch.

## Data verification

Use a non-production MongoDB database for end-to-end testing:

1. Register a test account from `/login` with an email address you control and a unique password. Registration creates the user, family, and `OWNER` membership in one transaction; the password is stored as a bcrypt hash.
2. Sign out and sign back in with the new account. A successful response sets the HTTP-only session cookie; a wrong password should be rejected.
3. Create an event with a budget, then add a function, expense, guest, vendor, checklist item, or schedule entry and select one or more events where prompted.
4. Refresh the workspace; the new record should be returned by its family-scoped GET route.
5. Change a task, shopping-item, reminder, or checklist status; refresh again to confirm the PATCH persisted.
6. Sign in as a user outside the family and confirm the same family ID is rejected.

The repository's automated tests exercise authentication logic with mocked persistence and unit-test backend validation, family isolation, and budget arithmetic. They do not claim that a live account was registered or that live MongoDB authentication was tested. Use a disposable database and account for end-to-end verification; never run destructive verification against production data.

Email invitations, outbound reminder notifications, and production hosting configuration are not included.
# kinfolk-family-dashboard
