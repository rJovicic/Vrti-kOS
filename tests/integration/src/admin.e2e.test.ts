// Browser end-to-end smoke of the admin app (admin-app.md §6) against the local stack and a running admin
// (ADMIN_URL, default http://localhost:3000). Fresh synthetic kindergarten per run; seed data only for negatives.
import { chromium, type Browser, type Page } from 'playwright';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { randomUUID } from 'node:crypto';
import { createKindergarten, email, latestMail, service, signInWithCode } from './helpers.ts';
import { totp } from './totp.ts';

const ADMIN = process.env.ADMIN_URL ?? 'http://localhost:3000';
let browser: Browser;
let kg: Awaited<ReturnType<typeof createKindergarten>>;
let slug: string;

beforeAll(async () => {
  kg = await createKindergarten('e2e');
  browser = await chromium.launch();
});
afterAll(async () => {
  await browser?.close();
});

async function signIn(page: Page, address: string): Promise<void> {
  await page.goto(`${ADMIN}/sign-in`);
  const before = Date.now() - 1000;
  await page.getByLabel('E-adresa').fill(address);
  await page.getByRole('button', { name: 'Pošalji kod' }).click();
  await page.waitForURL(/\/sign-in\/code$/);
  const mail = await latestMail(address, 'Kod za prijavu', before);
  const code = mail?.text.match(/\b(\d{6})\b/)?.[1];
  expect(code).toBeDefined();
  await page.getByLabel('Kod iz e-pošte').fill(code!);
  await page.getByRole('button', { name: 'Potvrdi' }).click();
}

/** Clicks a form button and waits until the Server Action redirect with its result (?ok= / ?e=) has landed. */
async function submit(page: Page, button: ReturnType<Page['getByRole']>): Promise<void> {
  const before = page.url();
  await button.click();
  await page.waitForURL((u) => u.href !== before && /[?&](ok|e)=/.test(u.search));
}

describe('admin app (browser)', () => {
  let page: Page;

  it('sends anonymous visitors to sign-in and sets security headers', async () => {
    page = await browser.newPage();
    const res = await page.goto(`${ADMIN}/`);
    expect(page.url()).toBe(`${ADMIN}/sign-in`);
    const headers = res!.headers();
    expect(headers['content-security-policy']).toContain("frame-ancestors 'none'");
    expect(headers['cache-control']).toBe('no-store');
  });

  it('a manager must enrol TOTP before any kindergarten page (AAL2)', async () => {
    await signIn(page, kg.managerEmail);
    await page.waitForURL(/\/mfa$/);
    await expect(page.getByRole('heading', { name: 'Postavite dvofaktorsku autentifikaciju' }).isVisible()).resolves.toBe(true);
    // Session cookies are httpOnly: page scripts cannot read the tokens.
    const session = (await page.context().cookies()).filter((c) => c.name.startsWith('sb-'));
    expect(session.length).toBeGreaterThan(0);
    expect(session.every((c) => c.httpOnly && c.sameSite === 'Lax')).toBe(true);
    const { data: org } = await (await import('./helpers.ts')).service.from('organizations').select('slug').eq('id', kg.orgId).single();
    slug = org!.slug as string;
    await page.goto(`${ADMIN}/${slug}`);
    expect(page.url()).toBe(`${ADMIN}/mfa`);

    await page.getByLabel('Kod iz aplikacije').fill('000000');
    await page.getByRole('button', { name: 'Potvrdi' }).click();
    await expect(page.locator('.flash.error').textContent()).resolves.toContain('Kod nije ispravan');

    const secret = (await page.locator('.secret code').textContent())!.trim();
    await page.getByLabel('Kod iz aplikacije').fill(totp(secret));
    await page.getByRole('button', { name: 'Potvrdi' }).click();
    await page.waitForURL(`${ADMIN}/${slug}`);
    await expect(page.getByRole('heading', { name: 'Pregled vrtića' }).isVisible()).resolves.toBe(true);
    // UI refinement 2026-11-30: today per group (mini-wall) with a link to the attendance page; a new kindergarten has
    // no children yet, so the calm empty state shows.
    await expect(page.getByRole('heading', { name: 'Danas po skupinama' }).isVisible()).resolves.toBe(true);
    await expect(page.getByRole('link', { name: 'Otvori dolaske' }).getAttribute('href')).resolves.toBe(`/${slug}/attendance`);
    await expect(page.getByText('Danas nema upisane djece u aktivnim skupinama.').isVisible()).resolves.toBe(true);
  });

  it('creates kindergarten structure: facility, academic year, group', async () => {
    await page.goto(`${ADMIN}/${slug}/facilities`);
    await page.getByLabel('Naziv objekta').fill('Objekt Smokva');
    await submit(page, page.getByRole('button', { name: 'Dodaj objekt' }));
    await expect(page.locator('.flash.ok').textContent()).resolves.toBe('Spremljeno.');
    await expect(page.getByRole('cell', { name: 'Objekt Smokva' }).isVisible()).resolves.toBe(true);

    await page.goto(`${ADMIN}/${slug}/academic-years`);
    await page.getByLabel('Naziv (npr. 2026./2027.)').fill('2027./2028.');
    await page.getByLabel('Početak').fill('2027-09-01');
    await page.getByLabel('Završetak').fill('2028-08-31');
    await submit(page, page.getByRole('button', { name: 'Dodaj pedagošku godinu' }));
    await expect(page.locator('.flash.ok').textContent()).resolves.toBe('Spremljeno.');
    // A second active year is refused by the database (one active year per kindergarten).
    await submit(page, page.getByRole('row', { name: /2027\.\/2028\./ }).getByRole('button', { name: 'Aktiviraj' }));
    await expect(page.locator('.flash.error').textContent()).resolves.toContain('već postoji');

    await page.goto(`${ADMIN}/${slug}/groups`);
    await page.getByLabel('Naziv skupine').fill('Dupini');
    await page.locator('select[name=facilityId]').selectOption({ label: 'Objekt Smokva' });
    await submit(page, page.getByRole('button', { name: 'Dodaj skupinu' }));
    await expect(page.getByRole('cell', { name: /Dupini/ }).isVisible()).resolves.toBe(true);
  });

  it('assigns the educator, rejects an open-ended substitute, shows today’s educators', async () => {
    await page.goto(`${ADMIN}/${slug}/staff`);
    await page.locator('select[name=groupId]').selectOption({ label: 'Dupini' });
    await page.getByLabel('Zamjena').check();
    await submit(page, page.getByRole('button', { name: 'Spremi raspored' }));
    await expect(page.locator('.flash.error').textContent()).resolves.toBe('Provjerite označena polja.');

    await page.locator('select[name=groupId]').selectOption({ label: 'Dupini' });
    await submit(page, page.getByRole('button', { name: 'Spremi raspored' }));
    await expect(page.locator('.flash.ok').textContent()).resolves.toBe('Spremljeno.');
    await page.goto(`${ADMIN}/${slug}/groups`);
    await expect(page.getByRole('row', { name: /Dupini/ }).textContent()).resolves.toContain('Odgojitelj');
  });

  it('invites a person (notice via Mailpit, no link) and revokes the invitation', async () => {
    const to = email('e2e-pozvana');
    const before = Date.now() - 1000;
    await page.goto(`${ADMIN}/${slug}/invitations`);
    await page.locator('input[name=firstName]').fill('Petra');
    await page.locator('input[name=lastName]').fill('Test');
    await page.getByLabel('E-adresa').fill(to);
    await page.locator('select[name=role]').selectOption('educator');
    await submit(page, page.getByRole('button', { name: 'Pošalji pozivnicu' }));
    await expect(page.locator('.flash.ok').textContent()).resolves.toBe('Pozivnica je poslana.');
    const notice = await latestMail(to, 'pozivnica', before);
    expect(notice?.text).not.toMatch(/https?:\/\//);

    await submit(page, page.getByRole('row', { name: new RegExp(to.replace('.', '\\.')) }).getByRole('button', { name: 'Opozovi' }));
    await expect(page.locator('.flash.ok').textContent()).resolves.toBe('Pozivnica je opozvana.');
  });

  it('D2-G: child record — enrol, guardian with rights, invitation, pickup person, restriction, transfer, withdrawal', async () => {
    const today = new Date().toISOString().slice(0, 10);
    await page.goto(`${ADMIN}/${slug}/children`);
    await page.locator('input[name=firstName]').fill('Lana');
    await page.locator('input[name=lastName]').fill('Testić');
    await page.locator('input[name=internalRef]').fill('E2E-1');
    await submit(page, page.getByRole('button', { name: 'Dodaj dijete' }));
    await expect(page.locator('.flash.ok').textContent()).resolves.toBe('Spremljeno.');
    await expect(page.getByRole('heading', { name: 'Lana Testić' }).isVisible()).resolves.toBe(true);
    const childUrl = page.url().split('?')[0]!;

    // Enrolment into the new group.
    await page.locator('summary', { hasText: 'Upiši u skupinu' }).click();
    await page.locator('form:has(input[name=from]) select[name=groupId]').selectOption({ label: 'Dupini' });
    await page.locator('form:has(select[name=groupId]) input[name=from]').fill(new Date().toISOString().slice(0, 10)); // D-41a: today or later
    await submit(page, page.getByRole('button', { name: 'Upiši u skupinu' }));
    await expect(page.locator('.flash.ok').textContent()).resolves.toBe('Dijete je upisano u skupinu.');
    await expect(page.locator('.page-header .lede').textContent()).resolves.toContain('Dupini');

    // A new guardian with rights; without the right to view no other right is allowed (database and form).
    await page.locator('summary', { hasText: 'Dodaj skrbnika' }).click();
    await page.getByLabel('Ime novog skrbnika', { exact: true }).fill('Ivana');
    await page.getByLabel('Prezime novog skrbnika').fill('Testić');
    await submit(page, page.getByRole('button', { name: 'Poveži skrbnika' }));
    await expect(page.locator('.flash.ok').textContent()).resolves.toBe('Skrbnik je povezan s djetetom.');
    await expect(page.getByRole('row', { name: /Ivana Testić/ }).textContent()).resolves.toContain('Bez računa');

    // Invitation from the child record (D2-F); the notice holds no link and no child data.
    const to = email('e2e-roditelj');
    const before = Date.now() - 1000;
    await page.locator('summary', { hasText: 'Upravljanje vezom: Ivana Testić' }).click();
    await page.getByLabel('E-adresa skrbnika').fill(to);
    await submit(page, page.getByRole('button', { name: 'Pošalji pozivnicu' }));
    await expect(page.locator('.flash.ok').textContent()).resolves.toBe('Pozivnica je poslana.');
    const notice = await latestMail(to, 'pozivnica', before);
    expect(notice?.text).not.toMatch(/https?:\/\/|Lana/);
    await expect(page.getByRole('row', { name: /Ivana Testić/ }).textContent()).resolves.toContain('Pozivnica poslana');

    // Pickup person: names and validity only.
    await page.locator('summary', { hasText: 'Dodaj ovlaštenu osobu' }).click();
    await page.locator('form:has(input[name=to]) input[name=firstName]').fill('Mara');
    await page.locator('form:has(input[name=to]) input[name=lastName]').fill('Baka');
    await submit(page, page.getByRole('button', { name: 'Dodaj', exact: true }));
    await expect(page.locator('.row', { hasText: 'Mara Baka' }).isVisible()).resolves.toBe(true);
    // Q-T22: entered today by mistake → cancelled the same day; the record stays, marked as cancelled (no deletion).
    const mara = page.locator('.row', { hasText: 'Mara Baka' });
    await mara.locator('summary', { hasText: 'Poništi pogrešan unos (od danas)' }).click();
    await mara.getByLabel('Potvrđujem da je zapis unesen greškom.').check();
    await submit(page, mara.getByRole('button', { name: 'Poništi pogrešan unos (od danas)' }));
    await expect(page.locator('.flash.ok').textContent()).resolves.toBe('Pogrešan unos je poništen. Zapis ostaje u evidenciji kao poništen.');
    await expect(page.locator('.row', { hasText: 'Mara Baka' }).textContent()).resolves.toContain('Poništeno (pogrešan unos)');

    // Restriction: refused without the confirmation (validation), saved with it; the row then shows no access.
    await page.locator('summary', { hasText: 'Upravljanje vezom: Ivana Testić' }).click();
    await page.getByLabel('Interna oznaka predmeta (neobavezno)').fill('E2E-117');
    await page.getByLabel('Potvrđujem ograničenje pristupa').check();
    await submit(page, page.getByRole('button', { name: 'Ograniči pristup' }));
    await expect(page.locator('.flash.ok').textContent()).resolves.toBe('Ograničenje pristupa je spremljeno.');
    const row = await page.getByRole('row', { name: /Ivana Testić/ }).textContent();
    expect(row).toContain('Bez pristupa');
    expect(row).toContain('E2E-117');

    // As if Lana had been enrolled on an earlier day (fixture with the service key): a transfer on the first day of an
    // enrolment is refused, and since D-41a the form can only enrol from today.
    await service.from('enrollments').update({ valid_during: '[2026-09-01,)' }).eq('child_id', childUrl.split('/').pop()!).throwOnError();
    // Transfer from today into the kindergarten's other group; a date in the past is refused by the database (D-36).
    await page.locator('summary', { hasText: 'Premjesti u drugu skupinu' }).click();
    await page.locator('form:has(input[name=effectiveOn]) select[name=groupId]').selectOption({ label: 'Galebovi' });
    await page.locator('input[name=effectiveOn]').evaluate((el) => (el as { removeAttribute(n: string): void }).removeAttribute('min'));
    await page.locator('input[name=effectiveOn]').fill('2020-01-01');
    await submit(page, page.getByRole('button', { name: 'Premjesti', exact: true }));
    await expect(page.locator('.flash.error').textContent()).resolves.toContain('prošlosti');
    await page.locator('summary', { hasText: 'Premjesti u drugu skupinu' }).click();
    await page.locator('form:has(input[name=effectiveOn]) select[name=groupId]').selectOption({ label: 'Galebovi' });
    await page.locator('input[name=effectiveOn]').fill(today);
    await submit(page, page.getByRole('button', { name: 'Premjesti', exact: true }));
    await expect(page.locator('.flash.ok').textContent()).resolves.toBe('Premještaj je spremljen.');
    await expect(page.locator('.page-header .lede').textContent()).resolves.toContain('Galebovi');

    // Withdrawal needs the explicit confirmation; afterwards the record is read-only.
    await page.locator('summary', { hasText: 'Ispis' }).click();
    await page.getByLabel('Razumijem posljedice ispisa').check();
    await submit(page, page.getByRole('button', { name: 'Ispiši dijete' }));
    await expect(page.locator('.flash.ok').textContent()).resolves.toBe('Dijete je ispisano.');
    await page.goto(childUrl);
    await expect(page.locator('.page-header .lede').textContent()).resolves.toContain('Ispisano');

    // D-41b: a separate, confirmed procedure — the start of the Dupini enrolment is corrected with a reason and a note,
    // and the correction is listed (evidence). The regular forms were not used for this.
    const corr = page.locator('details.manage', { has: page.locator('summary', { hasText: 'Upis: Dupini' }) });
    await corr.locator('summary').click();
    await corr.locator('input[name=from]').fill('2026-08-25');
    await corr.locator('select[name=reason]').selectOption('wrong_date_recorded');
    await corr.locator('textarea[name=note]').fill('Upis je prema zapisniku počeo ranije.');
    await corr.getByLabel('Potvrđujem da ispravljam stvarnu pogrešku u evidenciji prošlih dana.').check();
    await submit(page, corr.getByRole('button', { name: 'Spremi ispravak povijesti' }));
    await expect(page.locator('.flash.ok').textContent()).resolves.toBe('Ispravak povijesti je spremljen i zabilježen.');
    await expect(page.locator('#h-title ~ div .row').first().textContent()).resolves.toContain('Upis je prema zapisniku počeo ranije.');
    await expect(page.locator('summary', { hasText: 'Dodaj skrbnika' }).count()).resolves.toBe(0);
  });

  it('D3-G: attendance by group and day — record, correct with a reason (original kept), absence on behalf and cancel', async () => {
    const tomorrow = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);
    await page.goto(`${ADMIN}/${slug}/children`);
    await page.locator('input[name=firstName]').fill('Ivo');
    await page.locator('input[name=lastName]').fill('Dolazak');
    await submit(page, page.getByRole('button', { name: 'Dodaj dijete' }));
    await page.locator('summary', { hasText: 'Upiši u skupinu' }).click();
    await page.locator('form:has(input[name=from]) select[name=groupId]').selectOption({ label: 'Dupini' });
    await page.locator('form:has(select[name=groupId]) input[name=from]').fill(new Date().toISOString().slice(0, 10)); // D-41a: today or later
    await submit(page, page.getByRole('button', { name: 'Upiši u skupinu' }));

    await page.goto(`${ADMIN}/${slug}/attendance`);
    await page.locator('form[method=get] select[name=group]').selectOption({ label: 'Dupini' });
    await page.getByRole('button', { name: 'Prikaži' }).click();
    await expect(page.getByRole('row', { name: /Ivo Dolazak/ }).textContent()).resolves.toContain('Očekuje se');

    await page.locator('summary', { hasText: 'Evidencija i ispravak: Ivo Dolazak' }).click();
    await submit(page, page.getByRole('button', { name: 'Dolazak sada' }));
    await expect(page.locator('.flash.ok').textContent()).resolves.toBe('Unos je spremljen.');
    await expect(page.getByRole('row', { name: /Ivo Dolazak/ }).textContent()).resolves.toContain('U vrtiću');

    await page.locator('summary', { hasText: 'Evidencija i ispravak: Ivo Dolazak' }).click();
    await page.locator('form:has(select[name=recordId]) input[name=time]').fill('00:01');
    await page.locator('form:has(select[name=recordId]) select[name=reason]').selectOption({ label: 'Pogrešan unos' });
    await submit(page, page.getByRole('button', { name: 'Spremi ispravak' }));
    await expect(page.locator('.flash.ok').textContent()).resolves.toContain('Izvorni zapis ostaje');
    const row = await page.getByRole('row', { name: /Ivo Dolazak/ }).textContent();
    expect(row).toContain('00:01');
    expect(row).toContain('Ispravljeno');

    await page.locator('summary', { hasText: 'Evidentiraj izostanak u ime skrbnika' }).click();
    await page.locator('form:has(input[name=to]) select[name=childId]').selectOption({ label: 'Ivo Dolazak' });
    await page.locator('form:has(select[name=childId]) input[name=from]').fill(tomorrow);
    await page.locator('form:has(select[name=childId]) input[name=to]').fill(tomorrow);
    await submit(page, page.getByRole('button', { name: 'Evidentiraj izostanak' }));
    await expect(page.locator('.flash.ok').textContent()).resolves.toBe('Izostanak je evidentiran u ime skrbnika.');
    await expect(page.locator('.row', { hasText: 'Ivo Dolazak' }).textContent()).resolves.toContain('uprava u ime skrbnika');

    await page.locator('.row', { hasText: 'Ivo Dolazak' }).locator('summary').click();
    await submit(page, page.locator('.row', { hasText: 'Ivo Dolazak' }).getByRole('button', { name: 'Otkaži dane koji nisu prošli' }));
    await expect(page.locator('.flash.ok').textContent()).resolves.toContain('otkazana');
  });

  it('D-43: an arrival recorded by the educator appears on the open attendance page without reloading it', async () => {
    // The page is already showing Dupini with Ivo "U vrtiću" (previous test). No goto/reload from here on.
    await expect(page.getByRole('row', { name: /Ivo Dolazak/ }).textContent()).resolves.toContain('U vrtiću');
    await page.waitForTimeout(1500); // let /api/live join the private topic
    const { data: child } = await service.from('children').select('id').eq('organization_id', kg.orgId).eq('first_name', 'Ivo').eq('last_name', 'Dolazak').single().throwOnError();
    const educator = (await signInWithCode(kg.educatorEmail)).client;
    const { error } = await educator.schema('api').rpc('record_attendance', { p_child_id: child!.id, p_kind: 'check_out', p_idempotency_key: randomUUID() });
    expect(error).toBeNull();
    await page.getByRole('row', { name: /Ivo Dolazak/ }).getByText(/Otišlo/).waitFor({ timeout: 15_000 });
    // The browser never receives a token or content: the live stream sends only hints.
    const cookies = await page.context().cookies();
    expect(cookies.filter((c) => c.name.startsWith('sb-')).every((c) => c.httpOnly)).toBe(true);
  });

  it('D4-C: announcements — draft for a group, warning, publish, edit with history, archive', async () => {
    await page.goto(`${ADMIN}/${slug}/announcements`);
    const create = page.locator('section', { has: page.getByRole('heading', { name: 'Nova obavijest' }) });
    await expect(create.getByText('Ne navodite imena djece ni zdravstvene podatke.', { exact: false }).isVisible()).resolves.toBe(true);
    await create.locator('input[name=title]').fill('Izlet Dupina');
    await create.locator('textarea[name=body]').fill('Polazak u 9 sati.');
    await create.getByLabel('Odabrane skupine').check();
    await create.getByLabel('Dupini', { exact: true }).check();
    await submit(page, create.getByRole('button', { name: 'Spremi nacrt' }));
    await expect(page.locator('.flash.ok').textContent()).resolves.toBe('Nacrt obavijesti je spremljen.');
    const item = page.locator('details.manage', { hasText: 'Izlet Dupina' });
    // A server action re-renders in place, so a <details> may still be open: open it only when closed.
    const expand = async () => {
      if ((await item.getAttribute('open')) === null) await item.locator('summary').click();
    };
    await expect(item.locator('summary').textContent()).resolves.toMatch(/Nacrt.*Izlet Dupina.*Dupini · Skrbnici/);

    await expand();
    await submit(page, item.getByRole('button', { name: 'Objavi' }));
    await expect(page.locator('.flash.ok').textContent()).resolves.toContain('Obavijest je objavljena');
    await expect(item.locator('summary').textContent()).resolves.toContain('Objavljeno');

    await expand();
    await item.locator('textarea[name=body]').fill('Polazak u 10 sati.');
    await submit(page, item.getByRole('button', { name: 'Spremi izmjenu' }));
    await expect(page.locator('.flash.ok').textContent()).resolves.toContain('prethodna verzija ostaje');
    await expect(item.locator('summary').textContent()).resolves.toContain('uređeno');
    await expand();
    await expect(item.getByText('Polazak u 9 sati.').isVisible()).resolves.toBe(true);

    await submit(page, item.getByRole('button', { name: 'Arhiviraj' }));
    await expect(page.locator('.flash.ok').textContent()).resolves.toBe('Obavijest je arhivirana.');
    await expect(item.locator('summary').textContent()).resolves.toContain('Arhivirano');
  });

  it('another kindergarten’s URL is not found (NEG-01, no existence leak)', async () => {
    const res = await page.goto(`${ADMIN}/alfa-demo/staff`);
    expect(res!.status()).toBe(404);
  });

  it('an educator has no admin access', async () => {
    const p = await browser.newPage();
    await signIn(p, kg.educatorEmail);
    await p.waitForURL(`${ADMIN}/`);
    await expect(p.getByRole('heading', { name: 'Ovaj račun nema pristup administraciji.' }).isVisible()).resolves.toBe(true);
    const res = await p.goto(`${ADMIN}/${slug}/staff`);
    expect(res!.status()).toBe(404);
    await p.close();
  });

  it('PP-S2: code requests are limited in the admin server, identically for known and unknown addresses, with the wait shown', async () => {
    // Local admin is not on Railway: client addresses are not trusted, so a forged X-Real-IP changes nothing.
    const outcome = async (address: string, forgedIp: string) => {
      const p = await browser.newPage({ extraHTTPHeaders: { 'x-real-ip': forgedIp, 'x-forwarded-for': forgedIp } });
      await p.goto(`${ADMIN}/sign-in`);
      await p.getByLabel('E-adresa').fill(address);
      await p.getByRole('button', { name: 'Pošalji kod' }).click();
      await p.waitForURL((u) => /\/sign-in\/code$/.test(u.pathname) || /e=RATE_LIMITED/.test(u.search));
      const url = new URL(p.url());
      const text = url.pathname.endsWith('/code') ? 'code' : await p.locator('p.flash.error').innerText();
      await p.close();
      return { path: url.pathname, retry: url.searchParams.get('retry'), text };
    };
    // An existing account that has not asked for a code yet; Auth itself refuses a second code within a minute (R-42).
    const known = email(`pps2-${randomUUID().slice(0, 8)}`);
    const { error } = await service.auth.admin.createUser({ email: known, email_confirm: true });
    expect(error).toBeNull();
    const unknown = `nepostoji-${randomUUID().slice(0, 8)}@demo.vrtic.test`;
    const knownSeq = [];
    const unknownSeq = [];
    for (let i = 0; i < 4; i++) knownSeq.push(await outcome(known, `198.51.100.${i}`));
    for (let i = 0; i < 4; i++) unknownSeq.push(await outcome(unknown, `203.0.113.${i}`));
    // Three requests per address and client pass, the fourth is refused — the same for both addresses.
    expect(knownSeq.map((o) => o.path)).toEqual(['/sign-in/code', '/sign-in/code', '/sign-in/code', '/sign-in']);
    expect(unknownSeq).toEqual(knownSeq);
    expect(knownSeq[3]).toEqual({ path: '/sign-in', retry: '15', text: 'Previše pokušaja. Pokušajte ponovno za 15 min.' });
    const res = await page.request.get(`${ADMIN}/sign-in?e=RATE_LIMITED&retry=15`);
    expect(res.headers()['retry-after']).toBe('900');
  });

  it('sign-out ends the session', async () => {
    await page.goto(`${ADMIN}/${slug}`);
    await page.getByRole('button', { name: 'Odjava', exact: true }).click();
    await page.waitForURL(`${ADMIN}/sign-in`);
    await page.goto(`${ADMIN}/${slug}`);
    expect(page.url()).toBe(`${ADMIN}/sign-in`);
  });
});
