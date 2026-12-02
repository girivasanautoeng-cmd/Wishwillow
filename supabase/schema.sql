create extension if not exists pgcrypto;

create table if not exists public.wish_messages (
  id uuid primary key default gen_random_uuid(),
  recipient_name text not null,
  sender_name text not null,
  occasion text not null,
  message text not null,
  channel text not null check (channel in ('email','sms')),
  destination text not null,
  scheduled_at timestamptz not null,
  consent boolean not null default false check (consent = true),
  status text not null default 'pending' check (status in ('pending','processing','sent','failed')),
  sent_at timestamptz,
  failure_reason text,
  created_at timestamptz not null default now()
);

create index if not exists wish_messages_due_idx
  on public.wish_messages (scheduled_at)
  where status = 'pending';

alter table public.wish_messages enable row level security;
-- No anon/authenticated policies: only the Edge Functions' service-role key can access this table.
