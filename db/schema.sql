-- The shared library of patterns (app/api/library, lib/library/store.ts): what the assistant
-- drew, for every visitor. A row tells a pattern — its name, the pattern maker's note, what its
-- card shows — and where its drawing is: a JSON document in the "patterns" bucket (Neon Object
-- Storage, neon.ts), on the same branch as this table. Rows are only ever added.
create table if not exists patterns (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  note text not null default '',
  -- Key of the drawing in the bucket: { free, clasps, belts }.
  object_key text not null,
  -- The pieces side by side, as the card draws them: { pieces: [{ id, points }], width, height }.
  thumb jsonb not null,
  pieces integer not null,
  created_at timestamptz not null default now()
);
create index if not exists patterns_created_at on patterns (created_at desc);
-- Where the model picker files a pattern (lib/pattern/garments.ts Filing): on the men's shelf,
-- on the women's, on both ("tous": what anyone wears, and the patterns drawn before there were
-- shelves), or with what is not worn ("autre").
alter table patterns add column if not exists shelf text not null default 'tous' check (shelf in ('homme', 'femme', 'tous', 'autre'));

-- What each signed-in person (the SSO's subject, lib/auth/session.ts) keeps of their workshop
-- (lib/account/store.ts): one JSON document per part of it — "settings" (units, language…),
-- "workshop" (the mannequin and the garment as they were left), "library" (their own
-- patterns), "assistant" (their conversations), "embroidery" (their machine). Someone not
-- signed in keeps nothing: their workshop lasts as long as the page.
create table if not exists account_documents (
  sub text not null,
  key text not null,
  data jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (sub, key)
);
-- The parts an account keeps (lib/account/keys.ts): "textiles", "embroideries" and "morphologies" added 2026-12-14, "projects" the same day.
alter table account_documents drop constraint if exists account_documents_key_check;
alter table account_documents add constraint account_documents_key_check check (key in ('settings', 'workshop', 'library', 'assistant', 'embroidery', 'textiles', 'embroideries', 'morphologies', 'projects'));

-- What the AI (the assistant, the drawing of patterns) has cost, per person and per day
-- (lib/ai/guard.ts): requests and tokens, read before each call to keep everyone under the
-- day's allowance, and the whole app under its own.
create table if not exists ai_usage (
  sub text not null,
  day date not null default current_date,
  requests integer not null default 0,
  tokens bigint not null default 0,
  primary key (sub, day)
);
create index if not exists ai_usage_day on ai_usage (day);
