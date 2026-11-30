-- ADR-0020 / R-66: staging demo sign-in gate (migration 20261130100000_demo_sign_in.sql). The gate decides whether an
-- existing synthetic seed account may be signed in without a code; it issues nothing. Synthetic fixtures, rolled back.
-- End-to-end through the Edge Function and real Auth: tests/integration/src/demo-sign-in.test.ts.
begin;
create extension if not exists pgtap with schema extensions;
select plan(31);

-- Fixtures -------------------------------------------------------------------------------------------------------
insert into auth.users (id, email, aud, role, email_confirmed_at, banned_until, deleted_at) values
  ('d5370000-0000-4000-8000-000000000001', 'gate.aktivan@demo.vrtic.test',     'authenticated', 'authenticated', now(), null, null),
  ('d5370000-0000-4000-8000-000000000002', 'gate.suspendiran@demo.vrtic.test', 'authenticated', 'authenticated', now(), null, null),
  ('d5370000-0000-4000-8000-000000000003', 'gate.bezuloge@demo.vrtic.test',    'authenticated', 'authenticated', now(), null, null),
  ('d5370000-0000-4000-8000-000000000004', 'gate.blokiran@demo.vrtic.test',    'authenticated', 'authenticated', now(), now() + interval '1 day', null),
  ('d5370000-0000-4000-8000-000000000005', 'gate.nepotvrden@demo.vrtic.test',  'authenticated', 'authenticated', null,  null, null),
  ('d5370000-0000-4000-8000-000000000006', 'gate.limit@demo.vrtic.test',       'authenticated', 'authenticated', now(), null, null),
  ('d5370000-0000-4000-8000-000000000007', 'gate.izvan@gmail.test',            'authenticated', 'authenticated', now(), null, null);
insert into public.profiles (id, first_name, last_name)
select ('d5370000-0000-4000-8000-00000000000' || n)::uuid, 'Gate', n::text from generate_series(1, 7) n;
insert into public.organizations (id, name, slug) values ('d5370000-0000-4000-8000-00000000000a', 'Gate A', 'gate-a');
insert into public.memberships (organization_id, profile_id, role, status, valid_during) values
  ('d5370000-0000-4000-8000-00000000000a', 'd5370000-0000-4000-8000-000000000001', 'educator', 'active',    daterange(current_date - 10, null)),
  ('d5370000-0000-4000-8000-00000000000a', 'd5370000-0000-4000-8000-000000000002', 'guardian', 'suspended', daterange(current_date - 10, null)),
  ('d5370000-0000-4000-8000-00000000000a', 'd5370000-0000-4000-8000-000000000003', 'guardian', 'active',    daterange(current_date - 10, current_date - 1)),
  ('d5370000-0000-4000-8000-00000000000a', 'd5370000-0000-4000-8000-000000000004', 'guardian', 'active',    daterange(current_date - 10, null)),
  ('d5370000-0000-4000-8000-00000000000a', 'd5370000-0000-4000-8000-000000000005', 'guardian', 'active',    daterange(current_date - 10, null)),
  ('d5370000-0000-4000-8000-00000000000a', 'd5370000-0000-4000-8000-000000000006', 'guardian', 'active',    daterange(current_date - 10, null)),
  ('d5370000-0000-4000-8000-00000000000a', 'd5370000-0000-4000-8000-000000000007', 'guardian', 'active',    daterange(current_date - 10, null));

create function pg_temp.gate(email text, allowlisted boolean default true, client text default 'aaaaaaaaaaaaaaaa1111111111111111')
returns text language sql as $$ select decision from api.demo_sign_in_gate(email, allowlisted, client) $$;
create function pg_temp.last_reason() returns text language sql as $$
  select coalesce(details ->> 'reason', outcome) from audit.audit_events where action = 'auth.demo_sign_in' order by id desc limit 1 $$;

-- Privileges -------------------------------------------------------------------------------------------------------
select ok(not has_function_privilege('anon', 'api.demo_sign_in_gate(text, boolean, text)', 'EXECUTE'), 'anon cannot call the gate');
select ok(not has_function_privilege('authenticated', 'api.demo_sign_in_gate(text, boolean, text)', 'EXECUTE'), 'authenticated cannot call the gate');
select ok(has_function_privilege('service_role', 'api.demo_sign_in_gate(text, boolean, text)', 'EXECUTE'), 'service_role (Edge Function) can call the gate');
select ok(not has_function_privilege('authenticated', 'private.demo_sign_in_gate(text, boolean, text)', 'EXECUTE'), 'authenticated cannot call the private gate');
select is((select prosecdef from pg_proc where oid = 'api.demo_sign_in_gate(text, boolean, text)'::regprocedure), false,
  'exposed wrapper is SECURITY INVOKER (SR-API-01)');

set local role authenticated;
select throws_ok($$ select * from api.demo_sign_in_gate('gate.aktivan@demo.vrtic.test', true, 'aaaaaaaaaaaaaaaa1111111111111111') $$,
  '42501', null, 'a signed-in user is refused by the database');
reset role;

-- Decisions --------------------------------------------------------------------------------------------------------
select is(pg_temp.gate('gate.aktivan@demo.vrtic.test'), 'allowed', 'existing synthetic account with an active role → allowed');
select is((select user_id from api.demo_sign_in_gate('  GATE.Aktivan@demo.vrtic.test ', true, 'aaaaaaaaaaaaaaaa1111111111111111')),
  'd5370000-0000-4000-8000-000000000001'::uuid, 'address is normalised; the gate returns that person''s id');
select is(pg_temp.gate('gate.aktivan@demo.vrtic.test', false), 'refused', 'not on the seed allow-list → refused, even when the account exists');
select is(pg_temp.last_reason(), 'NOT_ALLOWLISTED', '… audited as NOT_ALLOWLISTED');
select is(pg_temp.gate('nepostoji@demo.vrtic.test'), 'refused', 'unknown account → refused');
select is(pg_temp.last_reason(), 'UNKNOWN_ACCOUNT', '… audited as UNKNOWN_ACCOUNT');
select is((select count(*)::int from auth.users where email = 'nepostoji@demo.vrtic.test'), 0, '… and no account is created');
select is(pg_temp.gate('gate.izvan@gmail.test'), 'refused', 'a real-looking domain → refused even if allow-listed and existing');
select is(pg_temp.last_reason(), 'NOT_SYNTHETIC', '… audited as NOT_SYNTHETIC');
select is(pg_temp.gate('gate.suspendiran@demo.vrtic.test'), 'refused', 'suspended membership → refused');
select is(pg_temp.gate('gate.bezuloge@demo.vrtic.test'), 'refused', 'membership that ended yesterday → refused');
select is(pg_temp.last_reason(), 'NO_ACTIVE_ROLE', '… audited as NO_ACTIVE_ROLE');
select is(pg_temp.gate('gate.blokiran@demo.vrtic.test'), 'refused', 'banned Auth user → refused');
select is(pg_temp.gate('gate.nepotvrden@demo.vrtic.test'), 'refused', 'unconfirmed Auth user → refused');

select throws_ok($$ select pg_temp.gate('gate.aktivan@demo.vrtic.test', true, '1.2.3.4') $$, '22023', null,
  'a raw network address is never accepted as client key');
select throws_ok($$ select pg_temp.gate('gate.aktivan@demo.vrtic.test', null) $$, '22023', null, 'missing allow-list verdict → error');

-- Audit content: no typed address is stored ----------------------------------------------------------------------
select is((select count(*)::int from audit.audit_events where action = 'auth.demo_sign_in' and details::text ~* '@'), 0,
  'the audit log never contains an e-mail address (SR-AUD-01)');
select is((select count(*)::int from audit.audit_events where action = 'auth.demo_sign_in' and outcome = 'success'
            and target_id = 'd5370000-0000-4000-8000-000000000001' and actor_id = target_id), 2,
  'each successful sign-in is audited with the person as actor and target');

-- Rate limits ----------------------------------------------------------------------------------------------------
-- Per account: 10 sign-ins per 10 minutes.
do $$ begin perform pg_temp.gate('gate.limit@demo.vrtic.test', true, md5('acct' || n)) from generate_series(1, 10) n; end $$;
select is(pg_temp.gate('gate.limit@demo.vrtic.test', true, 'bbbbbbbbbbbbbbbb2222222222222222'), 'rate_limited',
  '11th sign-in of one account within 10 minutes → rate limited (from any client)');
select is(pg_temp.gate('gate.aktivan@demo.vrtic.test', true, 'bbbbbbbbbbbbbbbb2222222222222222'), 'allowed',
  '… other accounts are not affected');

-- Per client: 30 attempts (refusals included) per 10 minutes.
do $$ begin perform pg_temp.gate('x' || n || '@demo.vrtic.test', false, 'cccccccccccccccc3333333333333333') from generate_series(1, 30) n; end $$;
select is(pg_temp.gate('gate.aktivan@demo.vrtic.test', true, 'cccccccccccccccc3333333333333333'), 'rate_limited',
  '31st attempt from one client within 10 minutes → rate limited, even for a valid account (probing is bounded)');
select is(pg_temp.last_reason(), 'RATE_LIMITED', '… audited as RATE_LIMITED');

-- Global: 120 attempts per 10 minutes, then at most 50 RATE_LIMITED rows are written.
do $$ begin perform pg_temp.gate('y' || n || '@demo.vrtic.test', false, md5('g' || n)) from generate_series(1, 120) n; end $$;
select is(pg_temp.gate('gate.aktivan@demo.vrtic.test', true, 'dddddddddddddddd4444444444444444'), 'rate_limited',
  'over 120 attempts in 10 minutes from all clients → everyone is rate limited');
do $$ begin perform pg_temp.gate('z' || n || '@demo.vrtic.test', false, md5('f' || n)) from generate_series(1, 80) n; end $$;
select ok((select count(*) from audit.audit_events where action = 'auth.demo_sign_in' and details ->> 'reason' = 'RATE_LIMITED') <= 50,
  'a flood cannot grow the audit log without bound (≤ 50 RATE_LIMITED rows per window)');

-- The gate writes only audit rows -----------------------------------------------------------------------------------
select is((select count(*)::int from auth.sessions where user_id in (select id from auth.users where email like 'gate.%')), 0,
  'the gate itself creates no session (Auth issues it afterwards)');

select * from finish();
rollback;
