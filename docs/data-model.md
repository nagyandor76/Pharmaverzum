# Pharmaverzum – adatmodell

_Jóváhagyva: 2026-12-11._

A futtatható séma (első migráció): [db/migrations/20261211000000_init.sql](../db/migrations/20261211000000_init.sql). A fogalmak jelentése: [GLOSSARY.md](../GLOSSARY.md). Döntések: [docs/adr/](adr/).

Cél: Railway PostgreSQL 16+, `citext` és `btree_gist` kiterjesztéssel. A séma kézzel írt; csak a C# backend éri el, Dapperrel (ADR 0003, ADR 0004). A Next.js megjelenítő réteg nem kapcsolódik az adatbázishoz.

## Fogalom → tábla

| Glossary                     | Tábla / mező                                                                       |
| ---------------------------- | ---------------------------------------------------------------------------------- |
| Szereplő (bármelyik fél)     | `party`; a szerepet a `party.kind` adja (`pharmacy` / `pharmacist`)                |
| Gyógyszertár                 | `party` + `pharmacy` (azonos `id`)                                                 |
| Nem regisztrált gyógyszertár | gyógyszertár, ahol `party.username IS NULL`                                        |
| Gyógyszerész / Helyettes     | `party` + `pharmacist` (azonos `id`) / `pharmacist.is_locum = true`                |
| Privát profil                | `pharmacist.is_private`                                                            |
| Belépési mód                 | nincs tábla: a munkamenet cookie-ban (`party.id` + `party.kind`)                                |
| Terület                      | `pharmacist_area`                                                                  |
| Elérhetőség                  | `availability`                                                                     |
| Idősáv típusa                | `slot_type`: `morning` (DE), `afternoon` (DU), `full_day` (EN), `night_duty` (UG)  |
| Igény                        | `need`                                                                             |
| Foglalási kérés              | `booking_request`                                                                  |
| Foglalás                     | `booking`                                                                          |
| Kapcsolat                    | `connection`                                                                       |
| Óradíj                       | `pharmacist.hourly_rate_huf`                                                       |
| Foglalkoztatási forma        | `pharmacist.employment_form`: `invoicing` (számlás), `simplified` (egyszerűsített) |
| Végzettség                   | `pharmacist.qualification`: `pharmacist` (gyógyszerész), `assistant` (szakasszisztens) |
| Álláskereső                  | `pharmacist.is_open_to_job AND NOT is_private`; mezőnként `pharmacist.job_show_*`  |
| Értékelés                    | `review`                                                                           |
| Pont                         | `pharmacist_points` nézet                                                          |
| Toplista                     | `toplist` nézet                                                                    |
| Álláshirdetés / Jelentkezés  | `job_posting` / `job_application`                                                  |
| Eladási hirdetés / Irányár   | `sale_listing` / `sale_listing.asking_price_huf`                                   |
| Apróhirdetés                 | `classified_ad`                                                                    |
| Sikeres ügylet               | `sale_listing.closed_successfully`, `classified_ad.successful_deals`               |
| Hirdetés állapota            | `status` (`draft`, `active`, `closed`) + `expires_at`                              |
| Üzenetszál / üzenet          | `message_thread` / `message`                                                       |
| Értesítés                    | `notification`, e-mailben: `email_outbox`                                          |

## ER-diagram

```mermaid
erDiagram
    county ||--o{ locality : "tartalmaz"
    party ||--o| pharmacy : "kind = pharmacy"
    party ||--o| pharmacist : "kind = pharmacist"

    pharmacist ||--o{ pharmacist_area : "Terület"
    pharmacist ||--o{ availability : "Elérhetőség"
    pharmacy ||--o{ need : "Igény"
    need ||--o{ booking_request : ""
    pharmacist ||--o{ booking_request : ""
    booking_request ||--o| booking : "elfogadva"
    booking ||--o{ review : "max 2 (irányonként)"
    pharmacy ||--o{ connection : ""
    pharmacist ||--o{ connection : ""

    pharmacy ||--o{ job_posting : ""
    job_posting ||--o{ job_application : ""
    pharmacist ||--o{ job_application : ""
    pharmacy ||--o{ sale_listing : ""
    party ||--o{ classified_ad : "tulajdonos"
    sale_listing ||--o{ listing_image : "max 10"
    classified_ad ||--o{ listing_image : "max 5"

    pharmacy ||--o{ message_thread : ""
    pharmacist ||--o{ message_thread : ""
    message_thread ||--o{ message : ""
    party ||--o{ notification : "címzett"
    party ||--o{ email_outbox : "címzett"

    party {
        bigint id PK
        text kind "pharmacy / pharmacist"
        citext username "NULL = nem regisztrált"
        timestamptz registered_at
        text display_name
        text phone
        citext email
        citext notification_email
    }
    pharmacy {
        bigint id PK "= party.id"
        text hph_customer_code
        text pharmacy_type
        smallint county_id
        int locality_id
        text street_address
        text contact_name
    }
    pharmacist {
        bigint id PK "= party.id"
        bool is_locum
        bool is_open_to_job
        bool is_private
        int hourly_rate_huf
        text employment_form
        text qualification
        text job_show_experience
        text job_show_bio
        text job_show_area
        text job_show_phone
        text job_show_email
    }
    pharmacist_area {
        bigint pharmacist_id
        smallint county_id
        int locality_id "NULL = egész megye"
    }
    availability {
        bigint pharmacist_id
        date day
        text slot_type
        time start_time
        time end_time
        tsrange period
    }
    need {
        bigint pharmacy_id
        date day
        text slot_type
        time start_time
        time end_time
        tsrange period
        timestamptz deleted_at
    }
    booking_request {
        bigint need_id
        bigint pharmacist_id
        text status
    }
    booking {
        bigint request_id
        bigint need_id
        bigint pharmacist_id
        tsrange period
        text status
        text cancelled_by
    }
    connection {
        bigint pharmacy_id PK
        bigint pharmacist_id PK
        bigint first_booking_id
    }
    review {
        bigint booking_id
        text direction
        smallint stars
        text text
    }
    job_posting {
        bigint pharmacy_id
        text job_title
        smallint weekly_hours
        date start_date
        text status
        timestamptz expires_at
    }
    job_application {
        bigint job_posting_id
        bigint pharmacist_id
        text status
    }
    sale_listing {
        bigint pharmacy_id
        text title
        text listing_kind
        bigint net_monthly_revenue_huf
        bigint asking_price_huf
        bool is_anonymous
        text status
    }
    classified_ad {
        bigint owner_party_id
        text category
        text offer_kind
        bigint price_huf
        int successful_deals
        text status
    }
    listing_image {
        bigint sale_listing_id
        bigint classified_ad_id
        text storage_key
        smallint position
        bool is_cover
    }
    message_thread {
        bigint pharmacy_id
        bigint pharmacist_id
        timestamptz pharmacy_last_read_at
        timestamptz pharmacist_last_read_at
    }
    message {
        bigint thread_id
        text sender "pharmacy / pharmacist"
        text body
        bigint about_xxx_id
    }
    notification {
        bigint recipient_party_id
        text kind
        text text
        text link_path
        timestamptz read_at
    }
    email_outbox {
        citext to_email
        text subject
        timestamptz sent_at
    }
```

## Fő tervezési döntések

### Szereplők: `party` közös szülő
Minden, ami a gyógyszertárban és a gyógyszerészben közös (felhasználónév, név, telefon, e-mail, értesítési e-mail, regisztráció ideje), a `party` táblában van. A `party.kind` mondja meg, melyik szerepről van szó (`pharmacy` vagy `pharmacist`). A `pharmacy` és a `pharmacist` táblának nincs saját azonosítója: az `id`-juk maga a `party.id`, és egy `(id, kind)` összetett FK garantálja, hogy például `pharmacy` sor csak `kind = 'pharmacy'` partyhoz tartozhat.

Hivatkozáskor minden tábla azt választja, amit ellenőrizni kell:
- `pharmacy_id → pharmacy(id)`, ha csak gyógyszertár lehet (igény, álláshirdetés, eladási hirdetés, üzenetszál patika oldala);
- `pharmacist_id → pharmacist(id)`, ha csak gyógyszerész lehet (elérhetőség, terület, kérés, jelentkezés);
- `party_id → party(id)`, ha bármelyik lehet (apróhirdetés tulajdonosa, értesítés és e-mail címzettje).

Új szereplő létrehozása egy tranzakcióban két beszúrás: előbb a `party`, majd a `pharmacy` vagy `pharmacist` sor ugyanazzal az `id`-val.

### Belépés
A `party.username` az egész rendszerben egyedi (kis- és nagybetű nem számít). A belépési gomb csak azt dönti el, hogy a talált party `kind`-ja melyik legyen: a gyógyszerész gombbal csak `pharmacist`, a gyógyszertár gombbal csak `pharmacy` lép be. Munkamenet-tábla nincs: a belépési cookie titkosított, a kulcsai a `data_protection_key` táblában vannak, hogy egy Railway-újratelepítés ne léptessen ki mindenkit.

### Nem regisztrált gyógyszertár
A patikalista importja `username` nélküli party + `pharmacy` sorokat hoz létre (`hph_customer_code` alapján frissíthető). Önregisztráció nincs (ADR 0002): a felhasználóneveket mi adjuk ki, ilyenkor a meglévő party kap `username`-et és `registered_at`-et. Regisztrált szereplőnél a telefonszám kötelező (CHECK a `party`-n); gyógyszerész mindig regisztrált, és az e-mail címe kötelező. A regisztrált gyógyszertár kapcsolattartója alkalmazásszabály, mert két táblát érint.

### Hely: `county` + `locality`
Budapest egy `county` sor (`is_capital`), a 23 kerülete `locality` sor (`kind = 'district'`). A többi település a KSH helységnévtárból kerül a `locality` táblába. Ahol megye és település is van, egy `(locality_id, county_id)` összetett FK garantálja, hogy a település tényleg abban a megyében van. A Terület egy sora vagy egész megye (`locality_id IS NULL`), vagy egy település / kerület.

### Idősávok és ütközés
Az elérhetőségnél és az igénynél a `slot_type` a címke, a `start_time` / `end_time` mindig ki van töltve (ha a felhasználó nem ad meg órát, az alkalmazás a típus alapértelmezését írja be: DE 8–13, DU 13–20, EN 8–20, UG 20–8). Ha `end_time <= start_time`, a sáv átnyúlik másnapra. A generált `period` (`tsrange`) teszi lehetővé, hogy maga az adatbázis tiltsa:

- egy gyógyszerész két átfedő elérhetőségét (pl. Délelőtt + Ügyelet egy napon rendben van, Délelőtt + Délután 12-től nem);
- egy helyettes két átfedő visszaigazolt foglalását;
- az előző esti ügyelettel ütköző másnap reggeli sávot.

Az időpontok helyi (budapesti) idő szerint, időzóna nélkül tárolódnak.

### Foglalási folyamat
- `need`: az állapota (nyitott / függő / foglalt) nincs eltárolva, a `need_status` nézet számolja. Törléskor `deleted_at` kerül rá, nem törlődik fizikailag.
- `booking_request`: egy igényhez egyszerre csak egy `pending` kérés lehet (részleges egyedi index). Opcionális `note` (max. 500 karakter). Ha a helyettes elfogad egy kérést, az alkalmazás az ő vele időben ütköző többi függő kérését `superseded` állapotba teszi, és értesíti a patikákat. A múltbeli napú függő kérés „elmaradt”, a foglalás nélküli múltbeli igény „betöltetlen”: mindkettő csak megjelenítés, nem tárolt állapot.
- `booking`: elfogadáskor jön létre. Összetett FK-val ugyanarra az igényre és gyógyszerészre mutat, mint a kérése. Egy igénynek legfeljebb egy visszaigazolt foglalása lehet. Lemondáskor `cancelled`, és az igény újra nyitott lesz.
- `connection`: az alkalmazás az első visszaigazolt foglaláskor szúrja be, és lemondás után is megmarad.
- „Teljesített” foglalás = visszaigazolt, és a vége a múltban van. Ebből számol a `pharmacist_points` (1 pont óránként) és erre engedi az alkalmazás az értékelést.

### Hirdetések
Mindhárom hirdetéstípus állapota `draft` / `active` / `closed`. A „lejárt” nincs eltárolva: `active`, ha `expires_at < now()`, így nincs szükség ütemezett feladatra. A meghosszabbítás az `expires_at` átírása. Az eladási hirdetésnél piszkozatban csak a cím kötelező, publikáláskor a többi kötelező mezőt CHECK kényszeríti ki. `asking_price_huf IS NULL` = ár megegyezés szerint. Az éves forgalom nem tárolt (havi × 12).

Nyilvános egy hirdetés, ha `status = 'active' AND expires_at > now()`; eladási hirdetésből egyelőre csak az eladó (`listing_kind = 'sale'`), a kiadó nem jelenik meg. A hirdetés saját oldala az azonosítóval címezhető (`/allasok/12`, `/elado-patikak/5`, `/aprohirdetesek/7`), nincs külön `slug` oszlop.

A kapcsolattartó neve mindenkinek látszik, a telefonszám és az e-mail cím csak belépett felhasználónak: vendégnek az API el sem küldi. Anonim eladási hirdetésnél se név, se elérhetőség, se pontos cím nem jelenik meg.

### Álláskereső
Nem hirdetés, hanem a gyógyszerész `is_open_to_job` jelzése (privát profillal nem jelenik meg). A név mindig látszik, vendégnek rövidítve. A tapasztalat, a bemutatkozás és a terület láthatósága `public` / `members` / `hidden` (`job_show_*`); a telefonszámé és az e-mailé csak `members` / `hidden` lehet (CHECK). Az álláskeresők nem kerülnek a sitemapbe, és a nézetük `noindex`.

### Képek
Egy `listing_image` tábla, amely pontosan egy eladási hirdetéshez vagy egy apróhirdetéshez tartozik. A fájl a Railway Bucketben van (`storage_key`), a backend szolgálja ki. Hirdetésenként egy borítókép és egyedi sorrend; a darabszám-korlát (10 / 5) alkalmazásszabály.

### Üzenetek és értesítések
- `message_thread`: egy gyógyszertár és egy gyógyszerész között egy szál (egyedi pár). Patika–patika és gyógyszerész–gyógyszerész üzenet nincs. Az olvasottságot a két oldal saját `*_last_read_at` oszlopa jelzi.
- Következmény: eladási hirdetésre (az anonimra is) csak gyógyszerész érdeklődhet üzenetben; apróhirdetésre üzenetben csak a másik oldal, egyébként a hirdetésen szereplő telefonszámon.
- `message`: a `sender` mondja meg, melyik oldal küldte; opcionálisan legfeljebb egy dologra hivatkozik (foglalás, álláshirdetés, eladási hirdetés, apróhirdetés).
- `notification`: harangértesítés. A foglalási folyamat eseményeinél (kérés érkezett, elfogadva, elutasítva, automatikusan elutasítva, visszavonva, lemondva) egy `email_outbox` sor is készül, amelyet az első verzió nem küld ki. Új üzenetről és értékelésről csak harangértesítés megy.

## Mit kényszerít ki az adatbázis, és mit az alkalmazás

| Adatbázis | Alkalmazás |
|---|---|
| egyedi felhasználónév, kis- és nagybetűtől függetlenül | privát profilt csak Kapcsolat láthat és kérhet fel |
| település a megadott megyében | Budapesten a kerület kötelező |
| átfedő elérhetőség / foglalás tiltva | kérés csak olyan helyettesnek, akinek a Területe lefedi a patikát |
| egy függő kérés igényenként, egy visszaigazolt foglalás igényenként | igény csak jövőbeli napra; törlés csak nyitott állapotban |
| foglalás ↔ kérés ↔ igény ↔ gyógyszerész konzisztencia | értékelés csak teljesített foglalásra, a végétől 14 napon belül |
| | kérés csak jelöltnek vagy Kapcsolatnak; ütköző függő kérések automatikus elutasítása |
| értékelés irányonként egyszer | képek darabszáma (10 / 5) |
| publikált eladási hirdetés kötelező mezői | óradíj csak belépett gyógyszertárnak látszik |
| kép pontosan egy hirdetéshez tartozik | |
| egy patika–gyógyszerész párnak egy üzenetszála | |
| `pharmacy` / `pharmacist` sor csak a megfelelő `kind`-ú partyhoz | regisztrált gyógyszertár kapcsolattartója kötelező |

## Nézetek

- `need_status`: az igény származtatott állapota (`open`, `pending`, `booked`).
- `pharmacist_points`: pontok a teljesített foglalások óráiból.
- `pharmacist_rating`, `pharmacy_rating`: átlagos csillagszám és az értékelések száma.
- `toplist`: pontok és értékelés, csak nem privát helyettesekkel.

## Kimaradt (szándékosan)

- Névjegy, körüzenet, ajánlatkérés, mentett keresés.
- Felhasználói tábla, több patika egy fiókban (a nagy rendszer hozza).
- Admin, moderáció, audit napló.
- Rögzített óradíj-összeg vagy számlázás: a rendszer nem számol pénzt.
