# TransitOps Supabase Deliverables

This repository currently uses `localStorage` as the database layer. The Supabase delivery package below is the handoff you can use to move the platform to a real backend without changing the business rules.

## Deliverables

1. `supabase/schema.sql`
   - Database schema for users, vehicles, drivers, trips, maintenance logs, expenses, and documents.
   - Enum types for roles and statuses.
   - Constraints for unique registrations, valid statuses, and numeric bounds.
   - RPC-style SQL functions for dispatch, complete, cancel, maintenance open/close flows.
   - Row Level Security policies.

2. `.env.example`
   - Environment placeholders for the Supabase project URL and keys.

3. This document
   - Implementation checklist and scope mapping for the hackathon submission.

## What The Schema Covers

- Authentication-backed user profiles.
- Vehicle registry with unique registration numbers.
- Driver management with license expiry and safety scores.
- Trip lifecycle from Draft to Dispatched to Completed or Cancelled.
- Maintenance workflow that automatically moves vehicles into and out of In Shop.
- Fuel and expense tracking with vehicle and trip linking.
- Document records for the bonus document manager feature.

## Recommended Frontend Connection Path

1. Add the Supabase JavaScript client.
2. Replace the current `localStorage` calls in `db.js` with a thin data access layer that calls Supabase tables and RPC functions.
3. Keep the current UI and business-rule validations in place.
4. Store the authenticated session in Supabase Auth instead of `sessionStorage` only.
5. Query dashboards and reports directly from Supabase views or RPC functions.

## Hackathon Scope Mapping

- Responsive web interface: already present.
- Authentication with RBAC: Supabase Auth plus `profiles.role`.
- CRUD for vehicles and drivers: `vehicles` and `drivers` tables.
- Trip management with validations: `trips` table plus `dispatch_trip`, `complete_trip`, and `cancel_trip`.
- Automatic status transitions: built into RPC functions and triggers.
- Maintenance workflow: `add_maintenance_log` and `close_maintenance_log`.
- Fuel and expense tracking: `expenses` table.
- Dashboard KPIs: computed from live Supabase data.
- Bonus features: charts, PDF export, reminders, document management, search, filters, dark mode.

## Deployment Notes

- Use Supabase Auth for email/password login.
- Store public client settings only in the browser.
- Keep service role keys server-side only if you add a backend.
- If you stay frontend-only for the hackathon, the anon key is sufficient with RLS enabled.

## Suggested Submission Package

- Live demo URL.
- Supabase project URL.
- SQL schema file.
- Environment sample file.
- README section describing the business rules and how Supabase enforces them.
