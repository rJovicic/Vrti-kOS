-- VrtićOS — staging-only demo sign-in gate (owner request 2026-11-30; ADR-0020, risk R-66).
--
-- The `demo-sign-in` Edge Function lets a tester type the e-mail of an existing SYNTHETIC seed account on the staging
-- web preview and get a real Supabase session without an e-mail code. This migration holds the database half: the
-- decision whether a given address may be signed in, the durable rate limit and the audit trail. It issues nothing
-- by itself: the session is issued afterwards by Auth (admin generateLink → verifyOtp), so the custom_access_token
-- hook (password ban, session limits — ADR-0019), RLS and every grant apply exactly as after an e-mail code.
--
-- Defence in depth (the Edge Function adds: an explicit flag, a hard-coded project allow-list, an exact Origin and the
-- allow-list generated from the seed inventory). Here, independently of the caller:
--   * service_role only (no grant to anon or authenticated); SECURITY DEFINER lives in `private` (SR-API-01);
--   * only `@demo.vrtic.test` addresses, only when the caller says the address is on the seed allow-list;
--   * only an existing, confirmed, not banned, not deleted Auth user — nothing is ever created;
--   * only a person with an active membership valid today (a suspended or ended person is refused);
--   * rate limits counted from the audit log itself (durable across function instances):
--       per client (hashed network address)  30 attempts / 10 min (refusals included → limits enumeration)
--       per account                          10 sign-ins / 10 min
--       everyone                             120 attempts / 10 min
--   * every attempt is audited (action `auth.demo_sign_in`): outcome, reason code, hashed client key — never the
--     typed address (SR-AUD-01: no personal data values in the audit log). Once the global limit is hit, at most 50
--     further `RATE_LIMITED` rows are written per 10 minutes, so a flood cannot grow the log without bound.
-- In production this function must never be reachable: the Edge Function is not deployed there and refuses to run on
-- any project but staging; the function below refuses any address outside the synthetic domain in any case.

create index audit_events_demo_sign_in_idx on audit.audit_events (occurred_at)
  where action = 'auth.demo_sign_in';

create function private.demo_sign_in_gate(p_email text, p_allowlisted boolean, p_client text)
returns table (decision text, user_id uuid)
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_email  text := lower(btrim(coalesce(p_email, '')));
  v_user   uuid;
  v_reason text;
  v_window constant interval := interval '10 minutes';
begin
  if p_client is null or p_client !~ '^[0-9a-f]{16,64}$' or p_allowlisted is null or char_length(v_email) > 254 then
    raise exception 'INVALID_ARGUMENTS' using errcode = '22023';
  end if;

  -- 1. Rate limits first, so refusals cannot be used to probe without limit.
  if (select count(*) from audit.audit_events a
        where a.action = 'auth.demo_sign_in' and a.occurred_at > now() - v_window and a.details ->> 'client' = p_client) >= 30
     or (select count(*) from audit.audit_events a
        where a.action = 'auth.demo_sign_in' and a.occurred_at > now() - v_window) >= 120 then
    if (select count(*) from audit.audit_events a
          where a.action = 'auth.demo_sign_in' and a.occurred_at > now() - v_window
            and a.details ->> 'reason' = 'RATE_LIMITED') < 50 then
      insert into audit.audit_events (organization_id, actor_id, action, target_table, outcome, details)
      values (null, null, 'auth.demo_sign_in', 'users', 'denied',
              jsonb_build_object('reason', 'RATE_LIMITED', 'client', p_client, 'via', 'demo_sign_in'));
    end if;
    return query select 'rate_limited'::text, null::uuid;
    return;
  end if;

  -- 2. Who may be signed in.
  if v_email !~ '^[a-z0-9._+-]{1,64}@demo\.vrtic\.test$' then
    v_reason := 'NOT_SYNTHETIC';
  elsif not p_allowlisted then
    v_reason := 'NOT_ALLOWLISTED';
  else
    select u.id into v_user
    from auth.users u
    where lower(u.email) = v_email
      and u.deleted_at is null
      and u.email_confirmed_at is not null
      and (u.banned_until is null or u.banned_until <= now())
      and coalesce(u.is_anonymous, false) = false;
    if v_user is null then
      v_reason := 'UNKNOWN_ACCOUNT';
    elsif not exists (
      select 1 from public.memberships m
      where m.profile_id = v_user and m.status = 'active'
        and m.valid_during @> private.org_today(m.organization_id)) then
      v_reason := 'NO_ACTIVE_ROLE';
    elsif (select count(*) from audit.audit_events a
             where a.action = 'auth.demo_sign_in' and a.occurred_at > now() - v_window
               and a.outcome = 'success' and a.target_id = v_user) >= 10 then
      v_reason := 'RATE_LIMITED';
    end if;
  end if;

  if v_reason is null then
    insert into audit.audit_events (organization_id, actor_id, action, target_table, target_id, outcome, details)
    values (null, v_user, 'auth.demo_sign_in', 'users', v_user, 'success',
            jsonb_build_object('client', p_client, 'via', 'demo_sign_in'));
    return query select 'allowed'::text, v_user;
  else
    insert into audit.audit_events (organization_id, actor_id, action, target_table, outcome, details)
    values (null, null, 'auth.demo_sign_in', 'users', 'denied',
            jsonb_build_object('reason', v_reason, 'client', p_client, 'via', 'demo_sign_in'));
    return query select case when v_reason = 'RATE_LIMITED' then 'rate_limited' else 'refused' end, null::uuid;
  end if;
end $$;
revoke all on function private.demo_sign_in_gate(text, boolean, text) from public, anon, authenticated;
grant execute on function private.demo_sign_in_gate(text, boolean, text) to service_role;
comment on function private.demo_sign_in_gate(text, boolean, text) is
  'Staging demo sign-in (ADR-0020, R-66): may this synthetic seed account be signed in without a code? Rate limit + audit. Issues no session.';

create function api.demo_sign_in_gate(p_email text, p_allowlisted boolean, p_client text)
returns table (decision text, user_id uuid)
language sql volatile security invoker set search_path = '' as $$
  select * from private.demo_sign_in_gate(p_email, p_allowlisted, p_client)
$$;
revoke all on function api.demo_sign_in_gate(text, boolean, text) from public, anon, authenticated;
grant execute on function api.demo_sign_in_gate(text, boolean, text) to service_role;
comment on function api.demo_sign_in_gate(text, boolean, text) is
  'Service-only entry for the staging demo-sign-in Edge Function (ADR-0020). Refuses everything but existing synthetic seed accounts.';
