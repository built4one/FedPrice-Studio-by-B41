-- FedPrice tables. Safe to run more than once, and safe to run on a database that already has the
-- Price to Win app's tables: accounts and workspaces are the same in both.
--
-- Everything lives in the private "app" schema, which Supabase's public API does not expose.
-- Run this as the login role the app uses, so that role owns the tables. See README.md.
create schema if not exists app;

create table if not exists app."user" (
  id text primary key,
  name text not null,
  email text not null unique,
  "emailVerified" boolean not null default false,
  image text,
  "createdAt" timestamptz not null default now(),
  "updatedAt" timestamptz not null default now()
);
create table if not exists app.session (
  id text primary key,
  "expiresAt" timestamptz not null,
  token text not null unique,
  "createdAt" timestamptz not null default now(),
  "updatedAt" timestamptz not null default now(),
  "ipAddress" text,
  "userAgent" text,
  "userId" text not null references app."user"(id) on delete cascade
);
create index if not exists session_by_user on app.session ("userId");
create table if not exists app.account (
  id text primary key,
  "accountId" text not null,
  "providerId" text not null,
  "userId" text not null references app."user"(id) on delete cascade,
  "accessToken" text,
  "refreshToken" text,
  "idToken" text,
  "accessTokenExpiresAt" timestamptz,
  "refreshTokenExpiresAt" timestamptz,
  scope text,
  password text,
  "createdAt" timestamptz not null default now(),
  "updatedAt" timestamptz not null default now()
);
create index if not exists account_by_user on app.account ("userId");
create table if not exists app.verification (
  id text primary key,
  identifier text not null,
  value text not null,
  "expiresAt" timestamptz not null,
  "createdAt" timestamptz not null default now(),
  "updatedAt" timestamptz not null default now()
);
create index if not exists verification_by_identifier on app.verification (identifier);
create table if not exists app."rateLimit" (
  id text primary key,
  key text not null unique,
  count integer not null,
  "lastRequest" bigint not null
);

create table if not exists app.workspace (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  created_at timestamptz not null default now()
);
create table if not exists app.member (
  user_id text primary key references app."user"(id) on delete cascade,
  workspace_id uuid not null references app.workspace(id) on delete cascade,
  role text not null check (role in ('owner', 'member')),
  created_at timestamptz not null default now()
);
create index if not exists member_by_workspace on app.member (workspace_id);

-- One-time links: join a workspace, or set a new password.
create table if not exists app.link (
  token_hash text primary key,
  kind text not null check (kind in ('join', 'reset')),
  workspace_id uuid not null references app.workspace(id) on delete cascade,
  role text not null default 'member' check (role in ('owner', 'member')),
  user_id text references app."user"(id) on delete cascade,
  created_by text references app."user"(id) on delete set null,
  expires_at timestamptz not null,
  used_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists link_by_workspace on app.link (workspace_id);

-- A company's indirect rates, with the accounts they were worked out from.
create table if not exists app.rate_set (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references app.workspace(id) on delete cascade,
  name text not null,
  data jsonb not null,
  rev integer not null default 1,
  updated_by text references app."user"(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists rate_set_by_workspace on app.rate_set (workspace_id, updated_at desc);

-- A bid is one JSON document, checked against the Bid schema on every write. rev stops two people from overwriting each other.
create table if not exists app.bid (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references app.workspace(id) on delete cascade,
  title text not null,
  due_date date,
  status text not null default 'draft' check (status in ('draft', 'approved', 'submitted', 'won', 'lost')),
  total numeric not null default 0,
  doc jsonb not null,
  rev integer not null default 1,
  created_by text references app."user"(id) on delete set null,
  updated_by text references app."user"(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index if not exists bid_by_workspace on app.bid (workspace_id, updated_at desc) where deleted_at is null;

create table if not exists app.bid_version (
  bid_id uuid not null references app.bid(id) on delete cascade,
  n integer not null,
  label text not null,
  total numeric not null,
  doc jsonb not null,
  created_by text references app."user"(id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (bid_id, n)
);

-- Who did what, for the bid's history.
create table if not exists app.activity (
  id bigint generated always as identity primary key,
  bid_id uuid not null references app.bid(id) on delete cascade,
  user_id text references app."user"(id) on delete set null,
  what text not null,
  at timestamptz not null default now()
);
create index if not exists activity_by_bid on app.activity (bid_id, id desc);

-- What a company told the search about itself. One per workspace.
create table if not exists app.profile (
  workspace_id uuid primary key references app.workspace(id) on delete cascade,
  doc jsonb not null,
  rev integer not null default 1,
  updated_by text references app."user"(id) on delete set null,
  updated_at timestamptz not null default now()
);

-- Work a company is deciding on, bidding on, or tracking for later.
create table if not exists app.opportunity (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references app.workspace(id) on delete cascade,
  notice_id text,
  doc jsonb not null,
  bid_id uuid references app.bid(id) on delete set null,
  rev integer not null default 1,
  created_by text references app."user"(id) on delete set null,
  updated_by text references app."user"(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index if not exists opportunity_by_workspace on app.opportunity (workspace_id, updated_at desc) where deleted_at is null;
-- The same notice can't be saved twice by two people in one company.
create unique index if not exists opportunity_by_notice on app.opportunity (workspace_id, notice_id) where deleted_at is null and notice_id is not null;
create index if not exists opportunity_by_bid on app.opportunity (bid_id) where bid_id is not null;

-- Suppliers and subcontractors a company works with.
create table if not exists app.partner (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references app.workspace(id) on delete cascade,
  doc jsonb not null,
  rev integer not null default 1,
  updated_by text references app."user"(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index if not exists partner_by_workspace on app.partner (workspace_id) where deleted_at is null;
