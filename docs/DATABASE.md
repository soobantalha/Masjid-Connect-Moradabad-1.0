# Database Architecture

Cloud Firestore is the system of record. All client writes that affect public or privileged data go through Cloud Functions except the narrowly validated initial registration/login records.

## Core collections

| Collection | Visibility | Purpose |
|---|---|---|
| `users` | Owner + Super Admin | Private Zimmedar/Super Admin identity, status, private mobile and assigned mosque |
| `mosques` | Public only when active + verified | Name, address, locality, city, state, coordinates, Maps URL and verification |
| `zimmedar_requests` | Owner + Super Admin | Pending application, verified email, private mobile and review status |
| `prayer_times` | Public | `{mosqueId}_{YYYY-MM-DD}` schedule with Azaan/Jamaat, source and actor |
| `prayer_update_logs` | Super Admin + assigned Zimmedar | Old values, new values, actor, status and timestamp |
| `mosque_events` | Published public | Events owned by one mosque |
| `global_events` | Published public | City events not attached to a mosque |
| `announcements` | Published public | Mosque notices and priority |
| `notification_logs` | Super Admin | FCM audience, status, message ID and errors |
| `visitor_analytics` | Super Admin | Daily aggregate events and unique installation counts |
| `visitor_tokens` | Server only | FCM web token, topic subscriptions, locale and platform |
| `verification_history` | Super Admin | Review, annual and transfer history |
| `audit_logs` | Super Admin | Append-only actor/action/old/new/target records |
| `admin_settings` | Public safe doc + private docs | Reliability, calculation, web ads and integration settings |
| `integration_settings` | Server only | Spreadsheet registry and sync lock |
| `mosque_sheets` | Super Admin | Per-mosque workbook mapping and sync status |
| `sheets_sync_queue` | Super Admin | Retryable create/update jobs |
| `sheets_sync_logs` | Super Admin | Run status, master IDs, workbook count and errors |
| `login_history` | Owner + Super Admin | Sign-in method/platform/timestamp |

There is no `qr_codes` collection, QR token model or QR scan analytics in the web-only product. Existing deployed legacy QR documents must be removed separately after owner review; the application no longer reads or writes them.

## Relationships

```text
users/{uid} ── mosqueId ──> mosques/{mosqueId}
zimmedar_requests/{uid} ── approval ──> mosques/{newMosqueId}
mosques/{mosqueId} ──< prayer_times/{mosqueId_date}
mosques/{mosqueId} ──< prayer_update_logs/{autoId}
mosques/{mosqueId} ──< mosque_events/{autoId}
mosques/{mosqueId} ──< announcements/{autoId}
mosques/{mosqueId} ──1 mosque_sheets/{mosqueId}
```

## Invariants

- Email/Google verifies account identity only. A request stays pending until independent approval.
- One primary active Zimmedar account per mosque in V1.0. Transfers revoke the old account.
- All schedule rows use `source: mosque-verified` or `calculated-estimate`; never interchange them.
- Every privileged mutation writes an audit record with old/new values where applicable.
- Client-provided roles, mosque IDs and prices/revenue are never trusted.
- No mobile app, QR system, Cloud Storage collection or uploaded document fields exist in V1.0.
- Prayer times use `HH:mm` in `Asia/Kolkata`; dates use `YYYY-MM-DD`.

## Expansion

Each mosque, event and settings record has a city dimension. Future Rampur/Sambhal/Amroha deployments can share one project with city-scoped FCM web topics and admin filters, or use the same schema in separate regional projects if governance requires isolation.
