# Vodič: testiranje na iPhoneu (Safari) — staging demo prijava

Stanje: **pripremljeno 2026-11-30, još nije izvedeno na uređaju.** Izvodi vlasnik sam, bez operatera.
Nadomješta korake „kod za prijavu” iz [iphone-safari-test-plan.md](iphone-safari-test-plan.md) (§1.4); ostatak tog
plana (klasifikacija nalaza, scenariji) i dalje vrijedi. Rezultate upiši u [pre-pilot-findings.md](pre-pilot-findings.md).
Samo staging i izmišljeni podaci. Pokriva R-44 (web dio), R-55 (Safari) i provjeru R-66 (demo prijava).

## 0. Jednokratno prije prvog testa (≈ 3 min, na računalu)

Demo prijava je na stagingu instalirana, ali **isključena** dok ne upišeš dvije vrijednosti (nisu tajne):

1. Otvori Supabase → projekt **vrticos-staging** (`hfwlfdgzgulbutnjttnq`) → **Edge Functions → Secrets**.
2. Dodaj:
   - `DEMO_SIGN_IN` = `enabled-staging-synthetic-only`
   - `DEMO_SIGN_IN_ORIGINS` = `https://mobile-web-staging-ba0c5e13.up.railway.app`
3. Spremi. Nema redeploya; vrijedi za minutu.

Dok to nije učinjeno, aplikacija nakon „Prijavi se” kaže *„Demo prijava trenutačno nije dostupna. Prijavite se kodom iz
e-pošte.”* — to je očekivano, nije greška.

## 1. Priprema na iPhoneu (1 min)

1. **Safari**, običan prozor (ne privatni).
2. Otvori **https://mobile-web-staging-ba0c5e13.up.railway.app**
3. Očekivano na vrhu, na svakom ekranu: **„STAGING · bez provjere identiteta · izmišljeni podaci”**.
   Ako toga nema — stani i javi.
4. Na prijavi: naslov **VrtićOS / Prijava**, žuti okvir **„Demo prijava bez provjere identiteta”**, polje E-adresa,
   gumb **Prijavi se**, poveznica **Prijava kodom iz e-pošte**.

### Demo računi (sve izmišljeno)

| Uloga | E-adresa | Što očekivati |
|---|---|---|
| Odgojiteljica Galebova (Alfa) | `odgojitelj.alfa.1@demo.vrtic.test` | Danas: Galebovi + Sunčice (zamjena) |
| Odgojiteljica (Alfa) | `odgojitelj.alfa.2@demo.vrtic.test` | jedna skupina Alfe |
| Roditelj (Alfa) | `roditelj.alfa.1@demo.vrtic.test` | Moja djeca: 2 djeteta Alfe |
| Roditelj (Beta) | `roditelj.beta.1@demo.vrtic.test` | samo dijete Bete |
| Roditelj u oba vrtića | `roditelj.oba@demo.vrtic.test` | jedno dijete u Alfi i jedno u Beti |
| Uprava (mobilno) | `uprava.alfa@demo.vrtic.test` | poruka „Uprava vrtića radi u web administraciji.” |

## 2. Scenariji (≈ 30 min)

Za svaki: **koraci → očekivano**. Ako se razlikuje: snimka zaslona + vrijeme (hh:mm) u nalaze.

**S1 Demo prijava odgojitelja.** Upiši `odgojitelj.alfa.1@demo.vrtic.test` → Prijavi se.
→ Za 1–3 s ekran **Moje skupine danas** s datumom ispod naslova; kartice Galebovi i Sunčice; donja traka s ikonama
Danas · Dolasci · Obavijesti · Razgovori · Profil. Nigdje „Vrtić Beta”.

**S2 Evidencija i potpisni pokret.** Dolasci → dodirni pločicu koja kaže *Očekuje se*.
→ Pločica se kroz ≈ 0,3 s puni zelenom odozdo, piše *U vrtiću od hh:mm*; dolje se pojavi crna traka s **Poništi**.
Dodirni **Poništi** unutar 10 s → pločica se isprazni, *Dolazak je poništen* / stanje *Očekuje se*.
(Ovo upisuje i odmah poništava stvarni sintetički zapis — dopušteno, staging.)

**S3 Smanjeno kretanje.** iPhone Postavke → Pristupačnost → Kretanje → **Smanji kretanje: uključeno**. Ponovi S2.
→ Pločica se mijenja odmah, bez punjenja; prijelazi među karticama bez pretapanja. Vrati postavku.

**S4 Osvježavanje i izravni URL.** Povuci Safari reload; zatim upiši `/attendance` iza adrese.
→ Ostaješ prijavljen, ekran Dolasci se učita.

**S5 Odjava.** Profil → **Odjava**. → Natrag na prijavu; Safari „natrag” ne otvara podatke.

**S6 Roditelj.** Prijavi se kao `roditelj.alfa.1@demo.vrtic.test`.
→ **Dobro jutro/dan/večer**, *Moja djeca* s 2 djeteta, gumb **Prijavi izostanak**; donja traka Početna · Obavijesti ·
Poruke · Profil. Otvori dijete → detalji; *Prijavi izostanak* → obrazac (možeš odustati).

**S7 Izolacija Alfa ↔ Beta.** Odjava → `roditelj.beta.1@demo.vrtic.test`.
→ Vidiš samo dijete Bete, nijedno ime iz S6. Zatim `roditelj.oba@…` → oba djeteta, svako sa svojim vrtićem.

**S8 Račun izvan liste.** Upiši `netko@gmail.com` → Prijavi se.
→ Crveni okvir *„Ova adresa nije demo račun za staging…”*, ostaješ na prijavi. Isto za
`nepostoji@demo.vrtic.test` i `smoke.uprava@demo.vrtic.test` (postoji, ali nije na listi).

**S9 Ograničenje pokušaja.** Isti račun prijavi i odjavi 11 puta zaredom unutar 10 min (ili ~30 pogrešnih adresa).
→ Poruka *„Previše pokušaja. Pričekajte trenutak.”*; nakon 10 min opet radi. (Neobavezno.)

**S10 Odjava sa svih uređaja.** Prijavi isti račun u dvije Safari kartice → u jednoj Profil → **Odjava sa svih
uređaja**. → Druga kartica najkasnije za ~15 min (ili odmah pri osvježavanju tokena) vraća na prijavu.

**S11 Prijava kodom i dalje postoji.** *Prijava kodom iz e-pošte* → vidi se *Pošalji kod*; *Natrag na demo prijavu*
vraća. (Kod na `.test` adrese ne stiže — to je očekivano.)

**S12 Tamna tema.** iPhone Postavke → Zaslon → Tamno. → Sve čitljivo, zelena ostaje zelena, prekidači u Profilu zeleni.

**S13 Veliki tekst.** Postavke → Pristupačnost → Zaslon i veličina teksta → Veći tekst (≈ 130 %).
→ Na Dolascima pločice u jednom stupcu, tekst se ne reže.

## 3. Uprava (admin na računalu, ≈ 10 min)

Admin **nema** demo prijavu: kod iz e-pošte + TOTP ostaju obavezni.

1. https://admin-staging-7d208881.up.railway.app → upiši **`ravnateljica.alfa@demo.vrtic.test`** (ne `uprava.alfa` —
   taj račun već ima TOTP iz operaterskog postavljanja, R-67) → *Pošalji kod*.
2. Kod: zatraži ga u Claude sesiji („kod ravnateljica.alfa”) ili ga operater generira skriptom
   `tests/integration/src/staging/code.ts`.
3. Prvi put: skeniraj QR u aplikaciji za autentifikaciju (Google/Microsoft Authenticator) i upiši 6 znamenki.
4. **Pregled vrtića** → novi odjeljak **Danas po skupinama**: kartica po skupini s brojkama i malim pločicama s
   inicijalima (zelena = u vrtiću, okvir = očekuje se, oker = izostanak). Klik na karticu → Dolasci te skupine.

## 4. Što javiti

Za svaki scenarij: ✅ / ❌ + snimka i vrijeme. Posebno: bilo što iz Bete viđeno kao Alfa (ili obrnuto) — **kritično**;
tekst koji se reže; poruka koja ne objašnjava što učiniti; nešto što se sporo učitava (> 3 s).

## 5. Nakon testiranja

Demo prijava ostaje samo za staging (R-66). Prije pilota: obrisati dva secretsa i funkciju `demo-sign-in`, ukloniti
`EXPO_PUBLIC_DEMO_SIGN_IN` s Railwaya ([ADR-0020](../decisions/0020-staging-demo-sign-in.md), „Exit conditions”).
