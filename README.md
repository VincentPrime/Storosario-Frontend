# SRCDC Cooperative – Frontend

React 18 + TypeScript + Vite, styled with Tailwind CSS and shadcn/ui components, with react-toastify for notifications.
Built against the `srcdc-backend` Express API and the `Srcdc Main` PostgreSQL schema.

## Run it

```bash
npm install
cp .env.example .env     # VITE_API_URL=http://localhost:5000/api
npm run dev              # http://localhost:5173
```

Start the backend first (`npm run dev` inside `srcdc_Backend`, port 5000). Its `CORS_ORIGIN=*` already allows the dev server.

```bash
npm run build            # type-check + production build into dist/
```

## What's inside

| Area | Who can use it | What it does |
| --- | --- | --- |
| Login | everyone | Separate Staff and Member sign-in (`/auth/employee/login`, `/auth/member/login`) |
| Member portal | members | Savings, special deposit, share capital, loan balance, deposit accounts, profile |
| Dashboard | staff | Outstanding principal, member count, applications waiting, loans to disburse |
| Members | loans, accounting, teller, admin | Search, register (teller/admin), edit, profile with accounts, loans, applications |
| Deposits | all staff | Accounts, products, transaction types; post and reverse transactions; change account status |
| Loans | all staff | Loans, applications (review → approve/reject/cancel), schedule, disburse, record payments, products, interest methods, mark overdue |
| Accounting | accounting, admin | Chart of accounts, balanced journal entry form, post/reverse, trial balance |
| Branches | all staff (admin edits) | Branch list and editing |
| Employees | admin | Staff profiles, logins, role and password changes |
| Access & audit | admin | Roles, permissions, per-employee role assignment, audit log viewer |

Menu items and buttons follow the same role rules as the backend routes (`superadmin` passes everything).
The backend still enforces everything; the UI only hides what a role can't use.

## Structure

```
src/
  components/ui/       shadcn/ui components (button, dialog, select, table, tabs, ...)
  components/common/   page header, status badges, pager, form dialog, member picker
  components/AppShell  sidebar + top bar + role route guard
  context/auth.tsx     session, login/logout, hasRole()
  hooks/               useAction (mutation + toast + refresh), lookups, tabs, debounce
  lib/                 axios client (token, 401 handling), types (mirror the schema), formatters
  pages/               one folder per area
```

Adding another shadcn component later: `npx shadcn@latest add <name>` works (see `components.json`).

## Things worth knowing

- Money arrives from PostgreSQL as strings (`NUMERIC`), so the types use `string | number` and all display goes through `money()`.
- The API returns no totals, so lists use Previous / Next paging (20 per page).
- Loans and applications only carry `financial_info_id`, so names are resolved from the first 200 members. Beyond 200 members, some rows will show "Unknown member"; a backend endpoint to fetch a member by `financial_info_id` would fix that.
- The backend has no "list permissions of a role" endpoint, so the role permission dialog shows only what you grant in that session.
- Members can only read their own summary and accounts (`/members/me`); transaction history is staff-only in the current API.
- The token is kept in `localStorage`; a 401 from any request signs the user out and shows a toast.
