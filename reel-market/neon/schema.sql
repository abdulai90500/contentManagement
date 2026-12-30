-- Reel Market schema for Neon (plain Postgres). Apply with: npm run db:migrate
-- Statements are separated by lines containing only "-- ---".
-- Access control lives in server code (lib/auth.ts), not in the database.

create table if not exists settings (key text primary key, value text not null);
-- ---
insert into settings values ('commission_rate','0.05'),('upload_fee','0') on conflict do nothing;
-- ---
create table if not exists users (
  id uuid primary key default gen_random_uuid(),
  email text unique not null,
  password_hash text not null,
  full_name text not null default '',
  role text not null default 'viewer' check (role in ('admin','creator','viewer')),
  status text not null default 'active' check (status in ('active','suspended')),
  created_at timestamptz default now()
);
-- ---
create table if not exists categories (id serial primary key, name text unique not null);
-- ---
insert into categories(name) values ('Education'),('Entertainment'),('Music'),('Tutorials'),('Comedy'),('Technology') on conflict do nothing;
-- ---
create table if not exists videos (
  id uuid primary key default gen_random_uuid(),
  creator_id uuid not null references users on delete cascade,
  title text not null, description text default '',
  category_id int references categories,
  tags text[] default '{}',
  price numeric(12,2) not null check (price >= 0),
  video_file text, preview_file text, thumbnail_file text,
  allow_download boolean default false,
  status text not null default 'draft' check (status in ('draft','pending','published','rejected')),
  views int default 0,
  created_at timestamptz default now()
);
-- ---
create table if not exists video_costs (video_id uuid primary key references videos on delete cascade, cost numeric(12,2) not null default 0);
-- ---
create table if not exists transactions (
  id uuid primary key default gen_random_uuid(),
  reference text unique not null,
  video_id uuid references videos on delete set null,
  buyer_id uuid references users,
  creator_id uuid references users,
  amount numeric(12,2) not null,
  provider text not null,
  status text not null default 'pending' check (status in ('pending','success','failed','refunded')),
  created_at timestamptz default now()
);
-- ---
create table if not exists purchases (
  id uuid primary key default gen_random_uuid(),
  video_id uuid not null references videos on delete cascade,
  buyer_id uuid not null references users on delete cascade,
  transaction_id uuid not null references transactions,
  created_at timestamptz default now(),
  unique (video_id, buyer_id)
);
-- ---
alter table purchases add column if not exists saved_to_library boolean not null default true;
-- ---
create table if not exists commissions (
  id uuid primary key default gen_random_uuid(),
  transaction_id uuid unique not null references transactions,
  rate numeric(5,4) not null, amount numeric(12,2) not null,
  created_at timestamptz default now()
);
-- ---
create table if not exists creator_balances (
  creator_id uuid primary key references users on delete cascade,
  available numeric(12,2) not null default 0 check (available >= 0),
  pending_withdrawal numeric(12,2) not null default 0 check (pending_withdrawal >= 0),
  withdrawn numeric(12,2) not null default 0
);
-- ---
create table if not exists withdrawals (
  id uuid primary key default gen_random_uuid(),
  creator_id uuid not null references users,
  amount numeric(12,2) not null check (amount > 0),
  method text not null check (method in ('orange_money','afrimoney','bank')),
  account text not null,
  status text not null default 'requested' check (status in ('requested','rejected','paid')),
  reference text, created_at timestamptz default now(), processed_at timestamptz
);
-- ---
create table if not exists video_views (id bigserial primary key, video_id uuid references videos on delete cascade, viewer_id uuid, created_at timestamptz default now());
-- ---
create table if not exists audit_logs (id bigserial primary key, admin_id uuid, action text, target text, created_at timestamptz default now());
-- ---
create or replace function complete_purchase(p_video uuid, p_buyer uuid, p_reference text, p_provider text)
returns uuid language plpgsql as $$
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
-- ---
create or replace function refund_transaction(p_tx uuid, p_admin uuid) returns void language plpgsql as $$
declare t transactions; c numeric;
begin
  select * into t from transactions where id = p_tx and status='success' for update;
  if not found then raise exception 'Not refundable'; end if;
  select amount into c from commissions where transaction_id = p_tx;
  update creator_balances set available = greatest(available - (t.amount - c), 0) where creator_id = t.creator_id;
  delete from commissions where transaction_id = p_tx;
  delete from purchases where transaction_id = p_tx;
  update transactions set status='refunded' where id = p_tx;
  insert into audit_logs(admin_id, action, target) values (p_admin, 'refund', p_tx::text);
end $$;
-- ---
create or replace function request_withdrawal(p_creator uuid, p_amount numeric, p_method text, p_account text) returns uuid
language plpgsql as $$
declare w uuid;
begin
  update creator_balances set available = available - p_amount, pending_withdrawal = pending_withdrawal + p_amount
    where creator_id = p_creator and available >= p_amount and p_amount > 0;
  if not found then raise exception 'Insufficient available balance'; end if;
  insert into withdrawals(creator_id, amount, method, account) values (p_creator, p_amount, p_method, p_account) returning id into w;
  return w;
end $$;
-- ---
create or replace function process_withdrawal(p_admin uuid, p_id uuid, p_approve boolean, p_reference text) returns void
language plpgsql as $$
declare w withdrawals;
begin
  select * into w from withdrawals where id = p_id and status='requested' for update;
  if not found then raise exception 'Not pending'; end if;
  if p_approve then
    update creator_balances set pending_withdrawal = pending_withdrawal - w.amount, withdrawn = withdrawn + w.amount where creator_id = w.creator_id;
    update withdrawals set status='paid', reference=p_reference, processed_at=now() where id = p_id;
  else
    update creator_balances set pending_withdrawal = pending_withdrawal - w.amount, available = available + w.amount where creator_id = w.creator_id;
    update withdrawals set status='rejected', processed_at=now() where id = p_id;
  end if;
  insert into audit_logs(admin_id, action, target) values (p_admin, case when p_approve then 'withdrawal_paid' else 'withdrawal_rejected' end, p_id::text);
end $$;
-- ---
create or replace function bump_views() returns trigger language plpgsql as $$
begin update videos set views = views + 1 where id = new.video_id; return new; end $$;
-- ---
drop trigger if exists on_view on video_views;
-- ---
create trigger on_view after insert on video_views for each row execute function bump_views();

-- ---
alter table users add column if not exists creator_type text check (creator_type in ('content_creator','movie','youtuber'));
-- ---
alter table users add column if not exists nin text;
-- ---
alter table users add column if not exists channel_url text;
-- ---
create unique index if not exists users_nin_unique on users(nin) where nin is not null;
-- ---
create table if not exists likes (
  video_id uuid not null references videos on delete cascade,
  user_id uuid not null references users on delete cascade,
  created_at timestamptz default now(),
  primary key (video_id, user_id)
);
-- ---
create table if not exists comments (
  id uuid primary key default gen_random_uuid(),
  video_id uuid not null references videos on delete cascade,
  user_id uuid not null references users on delete cascade,
  body text not null check (char_length(body) between 1 and 1000),
  created_at timestamptz default now()
);
-- ---
create index if not exists comments_video_idx on comments(video_id, created_at desc);

-- ---
update settings set value='0.03' where key='commission_rate';
-- ---
create table if not exists password_resets (
  token_hash text primary key,
  user_id uuid not null references users on delete cascade,
  expires_at timestamptz not null,
  used boolean not null default false
);

-- ---
alter table users add column if not exists username text;
-- ---
create unique index if not exists users_username_unique on users(lower(username)) where username is not null;
-- ---
alter table users add column if not exists photo_file text;

-- ---
alter table audit_logs add column if not exists details text;

-- ---
create table if not exists stored_files (
  name text primary key,
  bucket text not null,
  content_type text not null,
  data_base64 text not null,
  created_at timestamptz default now()
);

-- ---
alter table users drop constraint if exists users_creator_type_check;
-- ---
alter table users add constraint users_creator_type_check check (creator_type in ('music_video','movies','documentaries','content_creator','movie','youtuber'));

-- ---
alter table videos add column if not exists duration_seconds int default 0;
-- ---
alter table comments add column if not exists parent_id uuid references comments on delete cascade;
-- ---
create table if not exists watch_progress (
  user_id uuid not null references users on delete cascade,
  video_id uuid not null references videos on delete cascade,
  seconds int not null default 0,
  duration int not null default 0,
  updated_at timestamptz default now(),
  primary key (user_id, video_id)
);

-- ---
alter table videos add column if not exists content_type text default 'content_creator' check (content_type in ('content_creator','music_video','movies','documentaries'));
-- ---
update videos v set content_type = case
  when u.creator_type in ('content_creator','music_video','movies','documentaries') then u.creator_type
  when u.creator_type = 'movie' then 'movies'
  else 'content_creator'
end
from users u where u.id = v.creator_id and (v.content_type is null or v.content_type = 'content_creator');

-- ---
alter table stored_files add column if not exists total_bytes bigint default 0;
-- ---
alter table stored_files add column if not exists chunk_count int default 0;
-- ---
create table if not exists stored_chunks (
  name text not null references stored_files(name) on delete cascade,
  idx int not null,
  byte_offset bigint not null,
  byte_length int not null,
  data_base64 text not null,
  primary key (name, idx)
);

-- ---
alter table users add column if not exists identity_status text default 'unverified'
  check (identity_status in ('unverified','pending','verified','rejected'));
-- ---
alter table users add column if not exists identity_document_type text;
-- ---
alter table users add column if not exists identity_document_file text;
-- ---
alter table users add column if not exists identity_selfie_file text;
-- ---
update users set identity_status='pending'
where role='creator' and (identity_status is null or identity_status='unverified');
