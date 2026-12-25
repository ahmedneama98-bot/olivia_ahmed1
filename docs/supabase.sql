-- Olivia optional Supabase tables (JSON document per row). Run in the Supabase SQL editor.
do $$ declare t text; begin
  foreach t in array array['sales','purchases','suppliers','patients','employees','op_log','tickets','inventory','boxes','cash_tx','expenses'] loop
    execute format('create table if not exists public.%I (id text primary key, data jsonb not null, updated_at timestamptz default now())', t);
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists olivia_all on public.%I', t);
    execute format('create policy olivia_all on public.%I for all using (true) with check (true)', t);
  end loop;
end $$;
-- NOTE: the policy above is open for demo use; restrict it (auth.uid()) before production.
