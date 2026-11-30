import type { Route } from 'next';
import Link from 'next/link';
import { formatLongDate } from '@vrticos/i18n';
import { PageHeader } from '@/components/PageHeader';
import { getOrgContext, type OrgContext } from '@/lib/dal';
import { t } from '@/lib/i18n';

export const dynamic = 'force-dynamic';

export default async function Overview({ params }: { params: Promise<{ orgSlug: string }> }) {
  const { orgSlug } = await params;
  const ctx = await getOrgContext(orgSlug);
  const { supabase, org } = ctx;
  const count = { count: 'exact', head: true } as const;
  const [facilities, groups, staff, invitations, today] = await Promise.all([
    supabase.from('facilities').select('id', count).eq('organization_id', org.id).is('archived_at', null),
    supabase.from('groups').select('id', count).eq('organization_id', org.id).is('archived_at', null),
    supabase.from('memberships').select('id', count).eq('organization_id', org.id).eq('status', 'active').neq('role', 'guardian'),
    supabase.from('invitations').select('id', count).eq('organization_id', org.id).eq('status', 'pending').gt('expires_at', new Date().toISOString()),
    loadTodayWall(ctx),
  ]);
  const base = `/${org.slug}`;
  const tiles = [
    { label: t('admin.overview.facilities'), value: facilities.count, href: `${base}/facilities` },
    { label: t('admin.overview.groups'), value: groups.count, href: `${base}/groups` },
    { label: t('admin.overview.staff'), value: staff.count, href: `${base}/staff` },
    { label: t('admin.overview.pendingInvitations'), value: invitations.count, href: `${base}/invitations` },
  ];
  return (
    <>
      <PageHeader title={t('admin.nav.overview')} lede={`${formatLongDate(new Date(), org.timezone)} · ${t('admin.overview.lede')}`} />
      <section className="tiles" aria-label={t('admin.nav.overview')}>
        {tiles.map((tile) => (
          <Link key={tile.href} href={tile.href as Route} className="tile">
            <span className="tile-value">{tile.value ?? '—'}</span>
            <span className="tile-label">{tile.label}</span>
          </Link>
        ))}
      </section>
      <section className="today" aria-labelledby="today-title">
        <div className="section-head">
          <h2 id="today-title">{t('admin.overview.todayTitle')}</h2>
          <Link href={`${base}/attendance` as Route}>{t('admin.overview.todayLink')}</Link>
        </div>
        {today === null ? <p className="muted">{t('admin.overview.todayUnavailable')}</p> : null}
        {today?.length === 0 ? <p className="muted">{t('admin.overview.todayEmpty')}</p> : null}
        {today?.length ? (
          <ul className="walls">
            {today.map((g) => (
              <li key={g.id}>
                <Link
                  href={`${base}/attendance?group=${g.id}` as Route}
                  className="wall-card"
                  aria-label={t('admin.overview.wallLabel', { group: g.name, ...g.counts })}
                >
                  <span className="wall-name">{g.name}</span>
                  <span className="wall-counts" aria-hidden="true">
                    {g.counts.present} {t('attendance.present').toLowerCase()} · {g.counts.expected} {t('attendance.expected').toLowerCase()}
                    {g.counts.absent ? ` · ${g.counts.absent} ${t('attendance.absent').toLowerCase()}` : ''}
                  </span>
                  <span className="mini-wall" aria-hidden="true">
                    {g.children.map((c) => (
                      <span key={c.id} className={`mini-tag ${c.status}`} title={`${c.name} · ${t(`attendance.${c.status}`)}`}>
                        {c.initials}
                      </span>
                    ))}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        ) : null}
      </section>
    </>
  );
}

type WallStatus = 'expected' | 'present' | 'departed' | 'absent';
interface GroupWall {
  id: string;
  name: string;
  counts: Record<WallStatus, number>;
  children: { id: string; name: string; initials: string; status: WallStatus }[];
}

/**
 * DESIGN.md "admin mini-wall": today's state of every active group in the same language as the mobile tag wall
 * (initials + state colour + counts in text). Same read model as the attendance page (api.child_day_status, D3-C), read
 * as the manager, so RLS decides what is shown. null = could not load (the page still renders).
 */
async function loadTodayWall(ctx: OrgContext): Promise<GroupWall[] | null> {
  const { supabase, org, today } = ctx;
  const { data: groups, error } = await supabase.from('groups').select('id, name').eq('organization_id', org.id).is('archived_at', null).order('name');
  if (error) return null;
  const days = await Promise.all(
    (groups ?? []).map((g) => supabase.schema('api').rpc('child_day_status', { p_day: today, p_group_id: g.id })),
  );
  if (days.some((d) => d.error)) return null;
  const rows = days.map((d) => ((d.data ?? []) as { child_id: string; status: WallStatus | 'not_enrolled' }[]).filter((r) => r.status !== 'not_enrolled'));
  const ids = [...new Set(rows.flat().map((r) => r.child_id))];
  const { data: kids, error: kidsErr } = ids.length
    ? await supabase.from('children').select('id, first_name, last_name').in('id', ids)
    : { data: [], error: null };
  if (kidsErr) return null;
  const names = new Map((kids ?? []).map((k) => [k.id as string, { first: k.first_name as string, last: k.last_name as string }]));
  return (groups ?? [])
    .map((g, i) => {
      const children = rows[i]!.map((r) => {
        const n = names.get(r.child_id) ?? { first: '?', last: '' };
        return { id: r.child_id, name: `${n.first} ${n.last}`.trim(), initials: `${n.first[0] ?? ''}${n.last[0] ?? ''}`, status: r.status as WallStatus };
      });
      const counts = { expected: 0, present: 0, departed: 0, absent: 0 };
      for (const c of children) counts[c.status] += 1;
      return { id: g.id as string, name: g.name as string, counts, children };
    })
    .filter((g) => g.children.length > 0);
}
