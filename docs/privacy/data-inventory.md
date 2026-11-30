# Inventar osobnih podataka — nacrt v0

**Datum:** 2026-11-10 · **Faza:** 1 (izrađen ranije od plana jer ga traži specifikacija MVP-a; dovršava se u Fazi 2)
**Izvor:** [../product/functional-specs.md](../product/functional-specs.md), [../product/domain-model.md](../product/domain-model.md)

> ⚠️ Tehnički nacrt, ne pravna procjena. **Svrhe su prijedlozi**, **pravne osnove nisu utvrđene**, a uloga
> voditelja/izvršitelja za svaki redak je ⚖️ otvorena (Q-P01). Rokovi čuvanja su namjerno navedeni kao
> **pitanja**, ne kao odluke (Q-P09). Svi primjeri u razvoju i testovima su sintetički.

## 1. Ljestvica osjetljivosti (prijedlog — temelj za `data-classification.md`)
| Razina | Naziv | Opis | Primjeri |
|---|---|---|---|
| **R1** | Interno | Nije osobni podatak ili je trivijalan poslovni podatak | struktura vrtića, jelovnik |
| **R2** | Osobni | Osobni podaci odraslih u poslovnom kontekstu | ime djelatnika, e-pošta skrbnika |
| **R3** | Osobni — dijete | Bilo koji podatak koji se odnosi na identificirano dijete | upis, dolasci, izostanci |
| **R4** | Visoko osjetljivo | Podaci čije otkrivanje može ozbiljno naštetiti djetetu/obitelji ili mogu sadržavati posebne kategorije | ograničenja pristupa (obiteljske/sudske okolnosti), sadržaj poruka |
| **R5** | Posebne kategorije (čl. 9) | Zdravlje, biometrija itd. | **isključeno iz MVP-a** (D-9) |

## 2. Inventar

Kratice pristupa: **U** = uprava (`org_admin`, `director`), **O** = odgojitelj u opsegu rasporeda, **S** = skrbnik u opsegu
skrbničke veze, **P** = platform admin, **Sys** = sustav/procesi, **Sam** = osoba sama o sebi.
Lokacija: **DB** = baza (Supabase EU, ADR-0003 — prijedlog), **Auth** = Supabase Auth, **Push** = Expo/APNs/FCM,
**Mail** = pružatelj e-pošte (ADR-0007), **Mon** = praćenje grešaka (ADR-0007).

| ID | Kategorija | Ispitanici | Polja (MVP) | Svrha (prijedlog) | Izvor | Pristup | Osj. | Lokacija | MVP |
|---|---|---|---|---|---|---|---|---|---|
| DI-01 | Korisnički račun i autentikacija | skrbnici, djelatnici, admini | e-pošta, ID računa, MFA faktor, vrijeme prijave | identifikacija i sigurna prijava | osoba, pozivnica | Sam, Sys; U vidi e-poštu članova | R2 | Auth, Mail | Da |
| DI-02 | Profil korisnika | isto | ime, prezime, prikazno ime, jezik | prikaz u komunikaciji | uprava, osoba | Sam, U; O/S vide ime druge strane u kontekstu | R2 | DB | Da |
| DI-03 | Članstvo i uloga | isto | organizacija, uloga, status, valjanost; verzija i vrijeme potvrde čitanja obavijesti o privatnosti (FR-01-5, nije privola) | kontrola pristupa; dokaz da je obavijest prikazana | uprava | Sam, U | R2 | DB | Da |
| DI-04 | Raspored djelatnika | djelatnici | skupina, vrsta (redovni/zamjena), od–do, odobrio | kontrola pristupa, organizacija rada | uprava | Sam, U | R2 | DB | Da |
| DI-05 | Pozivnica | budući korisnici | e-pošta, ime, prezime, uloga, rok, status, tko je pozvao/opozvao; veza sa zapisom skrbnika (D2-F: pri prihvaćanju se račun pridružuje tom zapisu). Pozivnica unaprijed stvara Auth račun bez članstva (ADR-0017, R-43); obavijest e-poštom bez poveznice i bez podataka o djeci | kreiranje računa | uprava | U, Sys | R2 | DB, Auth, Mail | Da |
| DI-06 | Sesije i uređaji | korisnici | ID sesije, tip uređaja/OS, zadnja aktivnost, IP u auth logu | sigurnost računa | Sys | Sam, Sys | R2 | Auth | Da |
| DI-07 | Push token i postavke obavijesti | korisnici | token uređaja, platforma, postavke | dostava obavijesti | uređaj | Sys, Sam | R2 | DB, Push | Da |
| DI-08 | Struktura vrtića | — (pretežno nije osobni podatak) | vrtić, objekt (adresa objekta), ped. godina, skupina | organizacija rada | uprava, P | svi članovi u opsegu | R1 | DB | Da |
| DI-09 | Identifikacija djeteta | djeca | ime, prezime, interna oznaka, status (upisano/ispisano) i zadnji dan (D2-E, D-35) | identifikacija djeteta u svim funkcijama | uprava | U; O (svoje skupine); S (svoje dijete) | R3 | DB | Da |
| DI-10 | Upis | djeca | skupina, od–do (premještaj zatvara stari i otvara novi upis, povijest se čuva; ispis zatvara upis, veze i ovlaštenja sa zadnjim danom — D-35) | određivanje skupine i pristupa | uprava | U; O; S | R3 | DB | Da |
| DI-11 | Skrbnička veza | djeca, skrbnici | dijete, skrbnik, zastavice dozvola, valjanost | kontrola pristupa skrbnika | uprava | U; S (vlastita veza); O (D-31: samo ime i prezime skrbnika i prava za djecu iz svojih skupina danas, bez kontakata; vidi skrbnike djece u skupini za predaju) | R3 | DB | Da |
| DI-12 | Ograničenje pristupa | djeca, skrbnici | veza, opseg ograničenja, valjanost, interna referenca na dokument | zaštita djeteta, provedba odluka | uprava | **samo U**; Sys za provedbu; O vidi samo oznaku „Ograničeno” za djecu svoje skupine danas (D-33), bez reference, razloga i autora | **R4** | DB | Da |
| DI-13 | Ovlaštena osoba za preuzimanje | treće osobe | ime, prezime, valjanost po djetetu (D2-D); **telefon i odnos se ne prikupljaju niti pohranjuju** (Q-T13 zatvoren, D-34); bez korisničkog računa | sigurno preuzimanje djeteta | uprava (na zahtjev skrbnika) | U (unos/izmjena, MFA); O (samo danas valjane osobe za djecu svoje skupine danas, D-31); S (samo pregled, danas valjane osobe, uz pravo pregleda i bez aktivnog ograničenja) | R3 | DB | Da |
| DI-14 | Dolasci i odlasci | djeca, skrbnici/ovlaštene osobe (predaja), djelatnici (akter) | vrijeme, vrsta, akter, osoba predaje (referenca na vezu skrbnika ili ovlaštenu osobu, D3-H), izvor | evidencija prisutnosti i sigurnost djeteta | odgojitelj | U; O; S (status svog djeteta) | R3 | DB | Da |
| DI-15 | Ispravci dolazaka | isto | izvorni događaj, kategorija razloga, akter | točnost evidencije, odgovornost | odgojitelj, uprava | U; O (svoje) | R3 | DB | Da |
| DI-16 | Prijava izostanka | djeca, skrbnici | razdoblje, prijavitelj, vrijeme, izvor, status — **bez razloga** | informiranje vrtića o izostanku | skrbnik, uprava | U; O (skupina u razdoblju); S (sa `can_view`) | R3 | DB | Da |
| DI-17 | Obavijesti vrtića | autori (djelatnici) | naslov, tekst, autor, publika, verzije | informiranje skrbnika i djelatnika | uprava (odgojitelj?) | publika obavijesti, U | R2 (R3 ako tekst spominje dijete — upozorenje autoru) | DB | Da |
| DI-18 | Dnevni pregled skupine | djeca (skupno), autor | tekst, oznake aktivnosti, datum, autor | informiranje skrbnika o danu skupine | odgojitelj | skrbnici skupine tog dana, U, O | R3 | DB | Should |
| DI-19 | Razgovori i poruke | skrbnici, djelatnici, djeca (spominjana) | sudionici, tekst, vrijeme, povučeno | komunikacija vrtić–skrbnik o djetetu | sudionici | sudionici; U [Q-T16] | **R4** (sadržaj može sadržavati bilo što, uključujući zdravlje) | DB, Push (samo generička obavijest) | Should |
| DI-20 | Jelovnik | — (autor) | obroci, jela, opći alergeni jela | informiranje | uprava | svi u opsegu objekta | R1 | DB | Should |
| DI-21 | Kalendar | — (autor) | naslov, opis, vrijeme, publika | informiranje | uprava | publika | R1/R2 | DB | Should |
| DI-22 | Revizijski zapis | svi akteri, ciljevi (ID) | akter, uloga, radnja, ID cilja, vrijeme, ishod, korelacija | odgovornost, sigurnost, dokaz | Sys | U (svoja org.), P (samo konfiguracija) | R3 (povezuje aktere i djecu preko ID-a) | DB | Da |
| DI-23 | Zahtjevi ispitanika | podnositelji, djeca | vrsta, rok, status, koraci, izvoz (privremeno) | ispunjavanje prava ispitanika | skrbnik, djelatnik | U; P samo na pisani nalog | R3 | DB, privremena pohrana izvoza | Da |
| DI-24 | Infrastrukturni i sigurnosni logovi | korisnici | IP, user agent, zahtjevi, greške pristupa | sigurnost i rad sustava | Sys | platform tim (ograničeno) | R2 | Supabase, hosting (ADR-0006) | Da |
| DI-25 | Podaci o greškama | korisnici (pseudonimno) | stack trace, uređaj/OS, verzija app — **bez PII** (scrubbing) | otklanjanje grešaka | Sys | platform tim | R2 | Mon | Da |
| DI-26 | Korisnička podrška | podnositelji upita | e-pošta, opis problema | podrška | osoba | platform tim / U | R2 (R3/R4 ako korisnik pošalje podatke o djetetu) | alat za podršku [otvoreno] | Da |
| DI-27 | Sigurnosne kopije | svi gore | kopija baze | oporavak | Sys | platform tim (ograničeno) | najviša razina sadržaja (R4) | Supabase (PITR) | Da |
| DI-28 | Bilješke s intervjua validacije | sudionici intervjua (djelatnici vrtića, roditelji) | ime/uloga sudionika, bilješke — **bez podataka o djeci** | razvoj proizvoda | sudionik | VrtićOS tim | R2 | [otvoreno — alat za bilješke] | Faza 1 |

**Napomena o DI-28:** ovdje je VrtićOS vrlo vjerojatno samostalni voditelj obrade (nije obrada po uputi vrtića) ⚖️ —
vidi pravila u [../product/validation-plan.md](../product/validation-plan.md) §6.

## 3. Izvan MVP-a (ne prikupljati)
| ID | Kategorija | Razlog |
|---|---|---|
| DI-F1 | Fotografije i mediji djece | MVP opseg; zahtijeva model privola (D-15) i Fazu 11 |
| DI-F2 | Privole | nema svrhe temeljene na privoli u MVP-u (D-15) |
| DI-F3 | Zdravlje, alergije, posebna prehrana, lijekovi | D-9; posebna kategorija (R5) |
| DI-F4 | Razvojne bilješke, procjene, opažanja o djetetu | Q-P13; mogući DPIA kriterij "evaluacija" |
| DI-F5 | OIB, datum rođenja, adresa djeteta | Q-P03 — dok vrtić i pravnik ne potvrde nužnost |
| DI-F6 | Vrsta odnosa skrbnika (roditelj/udomitelj/skrbnik po rješenju) | može otkriti obiteljske/socijalne okolnosti (R4); Q-P11 |
| DI-F7 | Biometrija, lokacija, analitika ponašanja | zabranjeno briefom / ADR-0007 |

## 4. Pitanja o rokovima čuvanja (⚖️ Q-P09 — odluku donosi voditelj obrade)

Centralni pregled mehanizama, ovisnosti i dokaza: [../security/data-retention.md](../security/data-retention.md).
| ID | Pitanje |
|---|---|
| DI-01–03 | Koliko dugo nakon prestanka zadnjeg članstva račun ostaje? Briše li se račun automatski kad skrbnik nema više nijedno aktivno dijete? |
| DI-04 | Čuva li se povijest rasporeda kao dokaz tko je imao pristup djetetu — koliko dugo (veza s auditom)? |
| DI-05 | Neprihvaćene/istekle pozivnice — brisati nakon X dana? (prijedlog: kratko, npr. 30 dana) |
| DI-06, DI-24 | Rok auth i infrastrukturnih logova — ovisi o pružatelju i sigurnosnim potrebama. |
| DI-09–11, DI-13 | Što se čuva nakon ispisa djeteta i koliko? Je li dio evidencije propisan pravilnikom o pedagoškoj dokumentaciji ili arhivskim propisima (Q-P10)? |
| DI-12 | Ograničenja pristupa — čuvati koliko i odluka vrijedi + dokazni rok? |
| DI-14–16 | Dolasci i izostanci — postoji li zakonski rok (evidencija prisutnosti, financijska dokumentacija vrtića)? Ili samo tekuća + jedna godina? |
| DI-17, DI-18 | Obavijesti i dnevni pregledi — do kraja pedagoške godine + X? |
| DI-19 | Poruke — kratko (npr. kraj ped. godine) ili duže zbog dokaza komunikacije? |
| DI-22 | Audit — mora nadživjeti podatke na koje se odnosi? Koliko (prijedlog za raspravu: 1–3 godine)? |
| DI-23 | Evidencija zahtjeva ispitanika — dokaz ispunjavanja obveza; izvozi se brišu nakon preuzimanja/kratkog roka. |
| DI-27 | Rok sigurnosnih kopija (PITR prozor) i kako brisanje djeluje na kopije. |
| DI-28 | Bilješke s intervjua — prijedlog: do kraja Faze 4, zatim samo anonimizirani sažeci. |

## 5. Otvorena pitanja iz inventara
- Je li skrbniku potrebno prikazati ime djelatnika (DI-02) ili je dovoljna uloga ("odgojiteljica skupine")?
- ~~Vidi li odgojitelj sve skrbnike djeteta ili samo one s pravom preuzimanja (DI-11)?~~ Odlučeno D-31: odgojitelj vidi imena i prava svih skrbnika djece svoje skupine danas, bez kontakata; za ograničenu vezu samo oznaku (D-33).
- Smije li tekst obavijesti spominjati dijete (DI-17)? Prijedlog: ne; upozorenje autoru.
- Koji alat se koristi za korisničku podršku i bilješke s intervjua i gdje su podaci (DI-26, DI-28)?
- Jesu li podaci o djelatnicima (rasporedi) obrada u svrhu radnog odnosa za koju vrtić treba zasebnu obavijest zaposlenicima? ⚖️

## 6. Stanje provedbe nakon D2, D3 i D4 (2026-11-15)
Tehnički nacrt; pravne osnove, uloge i rokovi i dalje su otvoreni (Q-P01, Q-P09, R-53).

| Redak | Gdje se nalazi | Tko čita (provedeno u bazi) | Što se namjerno ne pohranjuje | Brisanje |
|---|---|---|---|---|
| DI-09 dijete | `children` | uprava (MFA); odgojitelj samo djecu svoje skupine danas; skrbnik samo povezanu djecu s pravom pregleda i bez aktivnog ograničenja | datum rođenja, OIB, adresa, fotografija, zdravstveni podaci (Q-P03, D-9) | nema; ispis = status + zadnji dan |
| DI-10 upis | `enrollments` | isto; odgojitelj samo današnje upise svojih skupina | — | nema; samo planirani upis prije početka (D-37) |
| DI-11 veza skrbnik–dijete | `guardians`, `child_guardians`, view `guardian_directory` | uprava; odgojitelj imena i prava (D-31) i oznaka „Ograničeno” (D-33); skrbnik samo vlastite neograničene veze | e-pošta i telefon skrbnika (e-pošta samo u pozivnici i Auth); veza na račun nije čitljiva nijednom klijentu, uprava vidi samo ima li račun | nema; samo planirana veza prije početka (D-37) |
| DI-12 ograničenje | `access_restrictions` | **samo uprava**; odgojitelj samo oznaku; skrbnik ništa | razlog i sadržaj odluke; samo interna oznaka predmeta (≤100) | nema; završava se valjanošću |
| DI-13 ovlaštena osoba | `pickup_authorizations` | uprava; odgojitelj i skrbnik samo danas valjane osobe | telefon, odnos prema djetetu, račun (D-34) | nema; samo planirano ovlaštenje prije početka (D-37) |
| DI-14/15 dolasci i ispravci (D3-A) | `attendance_records` | uprava; odgojitelj za djecu svoje skupine danas; skrbnik ne čita retke (samo status kroz D3-C, bez djelatnika) | slobodan tekst, napomene; razlog ispravka samo kao kategorija | nema (samo dodavanje); R-53 |
| DI-16 izostanak (D3-B) | `absence_records` | uprava; odgojitelj djece svoje skupine danas; skrbnik s pravom pregleda (i drugi skrbnik) | razlog, dijagnoza, slobodan tekst (FR-06-2, Q-P16) | nema; otkazivanje čuva povijest; R-53 |
| DI-14 osoba predaje (D3-H) | `attendance_records.handover_child_guardian_id` / `handover_pickup_id` (samo ID) | uprava; odgojitelj djece svoje skupine danas (popis osoba preko `api.handover_candidates`, samo imena i oznaka „Ograničeno”, D-38 b); skrbnik ne vidi tko je predao/preuzeo | slobodan tekst, nova osoba izvan popisa, kontakti, razlog ograničenja; na uređaju samo vrsta i ID osobe u šifriranom redu | nema (samo dodavanje) |
| DI-14 na uređaju (D3-E) | šifrirani SecureStore odgojitelja (Keychain/Keystore, samo ovaj uređaj) | samo prijavljeni odgojitelj | imena, skupine, slobodan tekst — red sadrži samo ID djeteta, vrstu, vrijeme, ključ i stanje slanja | pri svakoj odjavi; red drugog računa se odbacuje |
| DI-17 obavijest vrtića (D4-B) | `announcements`, `announcement_revisions` | uprava (sve, i nacrte i verzije); primatelji samo objavljene, publika se računa pri čitanju (skrbnici s pravom pregleda bez ograničenja, djelatnici skupine/objekta) | privitci, oznaka „hitno”, potvrde pročitanosti (Q-T15); audit bez teksta | nema; arhiviranje (R-53) |
| DI-18 dnevni pregled (D4-E) | `daily_entries` | uprava; odgojitelj skupine danas; skrbnik s pravom pregleda bez ograničenja za dane kad je njegovo dijete bilo u skupini | imena djece (upozorenje autoru), zdravstveni i razvojni podaci, fotografije, slobodne oznake (samo četiri fiksne); bez automatske analize teksta; skrbnik ne vidi ime autora | nema (R-53); audit bez teksta |
| DI-19 razgovori i poruke (D4-F, D-42) | `conversations` (dijete + skrbnik), `messages` | samo trenutni sudionici **tog** razgovora: jedan skrbnik (s pravom primanja poruka, bez ograničenja) i odgojitelji skupine djeteta danas; **drugi skrbnik istog djeteta nema pristup** (D-42); **uprava nema pristup** (D-42, Q-T16); bivši odgojitelj gubi cijeli razgovor | privitci, fotografije; ime djelatnika u prikazu (prikazuje se uloga); push bez sadržaja; povučena poruka gubi tekst | nema (R-53, rok Q-P09); audit bez teksta |
| Realtime nagovještaji (D-43) | `realtime.messages` (Supabase Realtime) | samo osoba čija je tema `user:<id>`; primatelje određuje baza pri događaju prema pravilima čitanja | imena, tekst poruka i objava, podaci o djetetu — poruka sadrži samo vrstu i ID-ove (dijete, zapis, razgovor, poruka, obavijest, objava, vrtić) i dan | Supabase Realtime briše stare dnevne particije automatski (točan rok potvrditi, R-53); isti podizvršitelj kao baza, nova svrha nije uvedena |
| Ispravci povijesti (D-41b) | `history_corrections` | samo uprava vrtića s MFA-om (RLS); aplikacijske uloge ne mogu mijenjati ni brisati (privilegije + okidač); privilegirani operater baze (vlasnik/superuser) mogao bi isključiti okidač — vanjski nepromjenjivi zapis nije izgrađen | bilješka ne ide u audit, zapisnike, obavijesti ni push; upozorenje u obrascu: bez zdravstvenih podataka i sadržaja sudskih dokumenata; **R4** jer je slobodan tekst | nema (R-53, rok Q-P09) |
| Poništeni zapisi istog dana (Q-T22) | `cancelled_at`, `cancelled_period` na upisima, vezama i ovlaštenim osobama | kao zapis (RLS); poništen zapis ne daje pristup | razlog samo kao kod u auditu | nema (R-53) |
| DI-07 obavijesti u aplikaciji (D4-A) | `notifications` (bez naslova, teksta, imena ili skupine — samo vrsta i ID resursa), `notification_preferences` | samo primatelj, dok je aktivan član vrtića; sadržaj se učitava pod pravilima izvornog resursa | sadržaj, imena, skupine | nema (R-53); postavke se brišu s profilom |
| DI-07 push token (D-40) | `push_tokens` (token, platforma, vremena — bez naziva ili modela uređaja); na uređaju u šifriranom SecureStoreu samo radi brisanja pri odjavi | nijedan klijent ga ne čita; samo dostavni proces (service role) | naziv, model i OS uređaja; sadržaj obavijesti | pri odjavi; na dojavu pružatelja da uređaj nije registriran; nakon 60 dana bez korištenja (predloženo). **Trenutačno se ne prikuplja** — aplikacija ne registrira stvarne uređaje dok vlasnik ne potvrdi aktivaciju; podizvršitelji i prijenos u SAD u [subprocessor-register.md](subprocessor-register.md) |
| DI-05 pozivnica | `invitations.guardian_id` | uprava | podaci o djetetu u poruci | R-53 (otvoreno) |

Skrbnik u aplikaciji vidi samo stanje svog djeteta za danas (stiglo u, otišlo u, izostanak), nikad tko je zabilježio; uprava u administraciji vidi i izvor (aplikacija, administracija). Obavijesti o izostanku (FS-08) ne postoje — nema push pružatelja ni tablice obavijesti.

**D4 bez novih podizvršitelja:** obavijesti, dnevni pregledi i razgovori ostaju u bazi. **D-40 (2026-11-16):** Expo Push → APNs/FCM odobren kao podizvršitelj s međunarodnim prijenosom, ali **neaktivan** — ništa se ne šalje i nijedan stvarni token se ne prikuplja dok vlasnik ne potvrdi račun, vjerodajnice, aktivaciju i pravilo Q-T05 ([subprocessor-register.md](subprocessor-register.md)).

Audit (DI-22) za sve navedeno bilježi ID-jeve, nazive stupaca, uloge i kodove razloga, nikad imena ni vrijednosti.


**Staging demo prijava (ADR-0020, 2026-11-30, samo staging, samo sintetički računi):** novi zapisi u auditu
(`auth.demo_sign_in`): ishod, kod razloga, ID izmišljene osobe (kod uspjeha) i **pseudonimni ključ klijenta** — prvih
16 bajtova SHA-256 sažetka mrežne adrese i datuma (mijenja se svaki dan), za ograničenje broja pokušaja. Upisana
e-adresa i sama mrežna adresa ne pohranjuju se nigdje; zapisnik funkcije bilježi samo ID-jeve i kodove. Novi
podizvršitelj: nema (Supabase je postojeći). U pilotu i produkciji ova obrada ne postoji (R-66, uvjeti isključenja).
