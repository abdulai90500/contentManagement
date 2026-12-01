-- Reel Market schema. Run in Supabase SQL editor.
create extension if not exists pgcrypto;

create table settings (key text primary key, value text not null);
insert into settings values ('commission_rate','0.05'),('upload_fee','0');

create table profiles (
  id uuid primary key references auth.users on delete cascade,
  full_name text not null default '',
  role text not null default 'viewer' check (role in ('admin','creator','viewer')),
  status text not null default 'active' check (status in ('active','suspended')),
  created_at timestamptz default now()
);

create table categories (id serial primary key, name text unique not null);
insert into categories(name) values ('Education'),('Entertainment'),('Music'),('Tutorials'),('Comedy'),('Technology');

create table videos (
  id uuid primary key default gen_random_uuid(),
  creator_id uuid not null references profiles on delete cascade,
  title text not null, description text default '',
  category_id int references categories,
  tags text[] default '{}',
  price numeric(12,2) not null check (price >= 0),
  video_path text,                                 -- private storage bucket 'videos'
  preview_path text,                               -- public bucket 'previews'
  thumbnail_url text,
  allow_download boolean default false,
  status text not null default 'draft' check (status in ('draft','pending','published','rejected')),
  views int default 0,
  created_at timestamptz default now()
);
create index on videos using gin (to_tsvector('simple', title || ' ' || coalesce(description,'')));

-- Production cost is private to the creator (and admin); kept out of the public videos row.
create table video_costs (video_id uuid primary key references videos on delete cascade, cost numeric(12,2) not null default 0);
alter table video_costs enable row level security;
create policy cost_rw on video_costs for all
  using (exists(select 1 from videos v where v.id = video_id and (v.creator_id = auth.uid())) or is_admin())
  with check (exists(select 1 from videos v where v.id = video_id and v.creator_id = auth.uid()));

create table transactions (
  id uuid primary key default gen_random_uuid(),
  reference text unique not null,
  video_id uuid references videos on delete set null,
  buyer_id uuid references profiles,
  creator_id uuid references profiles,
  amount numeric(12,2) not null,
  provider text not null,
  status text not null default 'pending' check (status in ('pending','success','failed','refunded')),
  created_at timestamptz default now()
);
create table purchases (
  id uuid primary key default gen_random_uuid(),
  video_id uuid not null references videos on delete cascade,
  buyer_id uuid not null references profiles on delete cascade,
  transaction_id uuid not null references transactions,
  created_at timestamptz default now(),
  unique (video_id, buyer_id)
);
create table commissions (
  id uuid primary key default gen_random_uuid(),
  transaction_id uuid unique not null references transactions,
  rate numeric(5,4) not null, amount numeric(12,2) not null,
  created_at timestamptz default now()
);
create table creator_balances (
  creator_id uuid primary key references profiles on delete cascade,
  available numeric(12,2) not null default 0 check (available >= 0),
  pending_withdrawal numeric(12,2) not null default 0 check (pending_withdrawal >= 0),
  withdrawn numeric(12,2) not null default 0
);
create table withdrawals (
  id uuid primary key default gen_random_uuid(),
  creator_id uuid not null references profiles,
  amount numeric(12,2) not null check (amount > 0),
  method text not null check (method in ('orange_money','afrimoney','bank')),
  account text not null,
  status text not null default 'requested' check (status in ('requested','rejected','paid')),
  reference text, created_at timestamptz default now(), processed_at timestamptz
);
create table video_views (id bigserial primary key, video_id uuid references videos on delete cascade, viewer_id uuid, created_at timestamptz default now());
create table audit_logs (id bigserial primary key, admin_id uuid, action text, target text, created_at timestamptz default now());
create table notifications (id bigserial primary key, user_id uuid references profiles on delete cascade, message text, read boolean default false, created_at timestamptz default now());

-- helpers
create function is_admin() returns boolean language sql stable security definer as
$$ select exists(select 1 from profiles where id = auth.uid() and role='admin' and status='active') $$;

-- New auth user -> profile. Only creator/viewer may be self-selected; admin is set manually.
create function handle_new_user() returns trigger language plpgsql security definer as $$
declare r text := coalesce(new.raw_user_meta_data->>'role','viewer');
begin
  if r not in ('creator','viewer') then r := 'viewer'; end if;
  insert into profiles(id, full_name, role) values (new.id, coalesce(new.raw_user_meta_data->>'full_name',''), r);
  if r = 'creator' then insert into creator_balances(creator_id) values (new.id); end if;
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function handle_new_user();

-- ===== Automatic 95/5 split. Called ONLY by the server (service role) after payment is verified. =====
create function complete_purchase(p_video uuid, p_buyer uuid, p_reference text, p_provider text)
returns uuid language plpgsql security definer as $$
declare v videos; rate numeric; fee numeric; tx uuid;
begin
  select * into v from videos where id = p_video and status = 'published';
  if not found then raise exception 'Video not available'; end if;
  if v.creator_id = p_buyer then raise exception 'Cannot buy own video'; end if;
  select value::numeric into rate from settings where key='commission_rate';
  fee := round(v.price * rate, 2);
  insert into transactions(reference, video_id, buyer_id, creator_id, amount, provider, status)
    values (p_reference, v.id, p_buyer, v.creator_id, v.price, p_provider, 'success') returning id into tx;
  insert into purchases(video_id, buyer_id, transaction_id) values (v.id, p_buyer, tx);
  insert into commissions(transaction_id, rate, amount) values (tx, rate, fee);
  insert into creator_balances(creator_id, available) values (v.creator_id, v.price - fee)
    on conflict (creator_id) do update set available = creator_balances.available + (v.price - fee);
  return tx;
end $$;
revoke all on function complete_purchase from public, anon, authenticated;

-- Refund: reverses creator credit and commission, never applied twice.
create function refund_transaction(p_tx uuid) returns void language plpgsql security definer as $$
declare t transactions; c numeric;
begin
  if not is_admin() then raise exception 'Admin only'; end if;
  select * into t from transactions where id = p_tx and status='success' for update;
  if not found then raise exception 'Not refundable'; end if;
  select amount into c from commissions where transaction_id = p_tx;
  update creator_balances set available = greatest(available - (t.amount - c), 0) where creator_id = t.creator_id;
  delete from commissions where transaction_id = p_tx;
  delete from purchases where transaction_id = p_tx;
  update transactions set status='refunded' where id = p_tx;
  insert into audit_logs(admin_id, action, target) values (auth.uid(), 'refund', p_tx::text);
end $$;

create function request_withdrawal(p_amount numeric, p_method text, p_account text) returns uuid
language plpgsql security definer as $$
declare w uuid;
begin
  update creator_balances set available = available - p_amount, pending_withdrawal = pending_withdrawal + p_amount
    where creator_id = auth.uid() and available >= p_amount and p_amount > 0;
  if not found then raise exception 'Insufficient available balance'; end if;
  insert into withdrawals(creator_id, amount, method, account) values (auth.uid(), p_amount, p_method, p_account) returning id into w;
  return w;
end $$;

create function process_withdrawal(p_id uuid, p_approve boolean, p_reference text) returns void
language plpgsql security definer as $$
declare w withdrawals;
begin
  if not is_admin() then raise exception 'Admin only'; end if;
  select * into w from withdrawals where id = p_id and status='requested' for update;
  if not found then raise exception 'Not pending'; end if;
  if p_approve then
    update creator_balances set pending_withdrawal = pending_withdrawal - w.amount, withdrawn = withdrawn + w.amount where creator_id = w.creator_id;
    update withdrawals set status='paid', reference=p_reference, processed_at=now() where id = p_id;
  else
    update creator_balances set pending_withdrawal = pending_withdrawal - w.amount, available = available + w.amount where creator_id = w.creator_id;
    update withdrawals set status='rejected', processed_at=now() where id = p_id;
  end if;
  insert into audit_logs(admin_id, action, target) values (auth.uid(), case when p_approve then 'withdrawal_paid' else 'withdrawal_rejected' end, p_id::text);
end $$;

-- ===== Row Level Security =====
alter table profiles enable row level security;
alter table videos enable row level security;
alter table transactions enable row level security;
alter table purchases enable row level security;
alter table commissions enable row level security;
alter table creator_balances enable row level security;
alter table withdrawals enable row level security;
alter table audit_logs enable row level security;
alter table settings enable row level security;
alter table video_views enable row level security;
alter table notifications enable row level security;
alter table categories enable row level security;

create policy cat_read on categories for select using (true);
create policy prof_read on profiles for select using (id = auth.uid() or is_admin() or role='creator');
create policy prof_admin on profiles for update using (is_admin());

-- Public sees only published videos; creators see own; admin sees all.
create policy vid_read on videos for select using (status='published' or creator_id = auth.uid() or is_admin());
create policy vid_insert on videos for insert with check (
  creator_id = auth.uid() and status in ('draft','pending')
  and exists(select 1 from profiles where id=auth.uid() and role='creator' and status='active'));
create policy vid_update on videos for update using (creator_id = auth.uid() and status <> 'published' or is_admin())
  with check ((creator_id = auth.uid() and status in ('draft','pending')) or is_admin());
create policy vid_delete on videos for delete using (creator_id = auth.uid() or is_admin());

-- Financial privacy: each party sees only own rows.
create policy tx_read on transactions for select using (buyer_id = auth.uid() or creator_id = auth.uid() or is_admin());
create policy pur_read on purchases for select using (buyer_id = auth.uid() or is_admin());
create policy com_read on commissions for select using (is_admin());
create policy bal_read on creator_balances for select using (creator_id = auth.uid() or is_admin());
create policy wd_read on withdrawals for select using (creator_id = auth.uid() or is_admin());
create policy audit_read on audit_logs for select using (is_admin());
create policy set_read on settings for select using (is_admin());
create policy set_write on settings for update using (is_admin());
create policy notif_read on notifications for select using (user_id = auth.uid());

-- Hide production_cost from other roles: expose via view for public browsing.
create view public_videos with (security_invoker = false) as
  select v.id, v.title, v.description, v.category_id, v.tags, v.price, v.thumbnail_url, v.preview_path,
         v.allow_download, v.views, v.created_at, v.creator_id, p.full_name as creator_name
  from videos v join profiles p on p.id = v.creator_id where v.status='published' and p.status='active';
grant select on public_videos to anon, authenticated;

-- Storage: create buckets in dashboard: 'videos' (PRIVATE), 'previews' (public), 'thumbnails' (public).
-- Creators upload to <their uid>/<file> only:
create policy "creators upload own videos" on storage.objects for insert to authenticated
  with check (bucket_id in ('videos','previews','thumbnails') and (storage.foldername(name))[1] = auth.uid()::text);

-- Keep videos.views in sync with video_views.
create function bump_views() returns trigger language plpgsql security definer as $$ begin update videos set views = views + 1 where id = new.video_id; return new; end $$;
create trigger on_view after insert on video_views for each row execute function bump_views();
