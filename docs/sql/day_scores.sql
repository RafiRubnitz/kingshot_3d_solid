-- Daily competition (2026-12-29). Additive: touches nothing that existed before.
-- The game talks only to the four functions below; the table itself has no policy, so nobody can read or write it directly.
create table public.day_scores (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  day integer not null,                                  -- days since 1970-01-01, the player's local date
  player uuid not null,                                  -- random id made on the device; never sent back to anyone
  code text not null unique,                             -- short public id for challenge links
  name text check (name is null or char_length(name) between 1 and 14),
  score integer not null check (score between 0 and 20000),
  wave smallint not null check (wave between 1 and 9),   -- wave reached
  won boolean not null,
  castle smallint not null check (castle between 0 and 100),
  gold integer not null check (gold between 0 and 6000),
  squares text not null check (squares ~ '^[012]{0,9}$'),  -- per wave: 2 no damage, 1 damaged, 0 fell here
  secs integer not null check (secs between 0 and 7200), -- game seconds
  ghost text check (ghost is null or char_length(ghost) <= 24000),
  hidden boolean not null default false,                 -- set by hand to take a row off the board
  unique (day, player)
);
create index day_scores_board on public.day_scores (day, score desc) where not hidden;
alter table public.day_scores enable row level security;
revoke all on public.day_scores from anon, authenticated;

-- Same formula as js/71_score.js: the server never trusts the total the phone sends.
create function public.ks_score(p_wave int, p_won boolean, p_castle int, p_gold int, p_squares text, p_part int)
returns int language sql immutable set search_path = '' as $$
  select case when p_won then 4500 + 1000 + 30 * p_castle + p_gold
              else 50 * p_wave * (p_wave - 1) + p_wave * p_part end          -- 100 per wave number cleared + share of the last
       + 100 * (char_length(p_squares) - char_length(replace(p_squares, '2', '')))
$$;

create function public.ks_clean_name(p text) returns text language sql immutable set search_path = '' as $$
  select nullif(left(btrim(regexp_replace(regexp_replace(coalesce(p, ''), '[^[:alnum:]א-ת ''"._-]', '', 'g'), '\s+', ' ', 'g')), 14), '')
$$;

create function public.day_board(p_day int, p_player uuid default null)
returns jsonb language sql stable security definer set search_path = '' as $$
  with d as (select s.*, rank() over (order by s.score desc) as rk from public.day_scores s where s.day = p_day and not s.hidden),
       me as (select * from d where p_player is not null and player = p_player)
  select jsonb_build_object(
    'day', p_day, 'n', (select count(*) from d),
    'me', (select jsonb_build_object('rank', rk, 'score', score, 'code', code, 'name', name, 'below', (select count(*) from d x where x.score < me.score)) from me),
    'top', coalesce((select jsonb_agg(jsonb_build_object('rank', t.rk, 'name', t.name, 'score', t.score, 'won', t.won, 'wave', t.wave, 'castle', t.castle, 'code', t.code,
              'me', p_player is not null and t.player = p_player, 'ghost', t.ghost is not null) order by t.score desc, t.id)
            from (select * from d order by score desc, id limit 10) t), '[]'::jsonb),
    'prev', (select jsonb_build_object('name', y.name, 'score', y.score, 'code', y.code) from public.day_scores y where y.day = p_day - 1 and not y.hidden order by y.score desc, y.id limit 1))
$$;

create function public.day_submit(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_day int := (p->>'day')::int; v_player uuid := (p->>'player')::uuid; v_wave int := (p->>'wave')::int; v_won boolean := (p->>'won')::boolean;
  v_castle int := (p->>'castle')::int; v_gold int := (p->>'gold')::int; v_sq text := coalesce(p->>'squares', ''); v_part int := (p->>'part')::int;
  v_secs int := (p->>'secs')::int; v_utc int; v_ok boolean;
begin
  v_utc := floor(extract(epoch from now()) / 86400)::int;
  v_ok := v_day between v_utc - 2 and v_utc + 1
    and v_wave between 1 and 9 and v_castle between 0 and 100 and v_gold between 0 and 4000 and v_part between 0 and 99
    and v_sq ~ '^[012]+$' and char_length(v_sq) = v_wave
    and v_secs between 20 * v_wave and 7200                       -- no wave can be played faster than this
    and (case when v_won then v_wave = 9 and v_castle >= 1 and v_sq !~ '0'
              else v_castle = 0 and v_gold = 0 and right(v_sq, 1) = '0' and left(v_sq, v_wave - 1) !~ '0' end);
  if v_ok is not true then raise exception 'bad score' using errcode = '22023'; end if;
  if (select count(*) from public.day_scores where created_at > now() - interval '1 minute') > 200
    or (select count(*) from public.day_scores where day = v_day) > 50000 then raise exception 'busy' using errcode = '53400'; end if;
  insert into public.day_scores (day, player, code, name, score, wave, won, castle, gold, squares, secs, ghost)
  values (v_day, v_player, translate(encode(extensions.gen_random_bytes(6), 'base64'), '+/', 'xZ'), public.ks_clean_name(p->>'name'),
    public.ks_score(v_wave, v_won, v_castle, v_gold, v_sq, v_part), v_wave, v_won, v_castle, v_gold, v_sq, v_secs,
    case when char_length(p->>'ghost') <= 24000 then p->>'ghost' end)
  on conflict (day, player) do nothing;                            -- the first run of the day is the one that counts
  return public.day_board(v_day, v_player);
end $$;

create function public.day_name(p_day int, p_player uuid, p_name text) returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  update public.day_scores set name = public.ks_clean_name(p_name) where day = p_day and player = p_player;
  return public.day_board(p_day, p_player);
end $$;

create function public.day_run(p_code text) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('day', day, 'name', name, 'score', score, 'wave', wave, 'won', won, 'castle', castle, 'squares', squares, 'ghost', ghost)
  from public.day_scores where code = p_code and not hidden
$$;

revoke all on function public.ks_score(int, boolean, int, int, text, int), public.ks_clean_name(text), public.day_board(int, uuid),
  public.day_submit(jsonb), public.day_name(int, uuid, text), public.day_run(text) from public, anon, authenticated;
grant execute on function public.day_board(int, uuid), public.day_submit(jsonb), public.day_name(int, uuid, text), public.day_run(text) to anon;
