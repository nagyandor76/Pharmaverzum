-- migrate:up
-- Pharmaverzum – PostgreSQL séma (átnézésre)
-- Cél: Railway PostgreSQL (16+). Kiterjesztések: citext, btree_gist (mindkettő a standard contrib része).
-- Az időpontok helyi (Europe/Budapest) idő szerint, időzóna nélkül tárolódnak; a kapcsolat TimeZone-ja Europe/Budapest.
-- Részletes magyarázat: docs/data-model.md

CREATE EXTENSION IF NOT EXISTS citext;
CREATE EXTENSION IF NOT EXISTS btree_gist;

-- =====================================================================
-- Törzsadatok
-- =====================================================================

-- Megye; Budapest is itt szerepel (is_capital), a kerületei a locality táblában.
CREATE TABLE county (
    id          smallint PRIMARY KEY,
    name        text     NOT NULL UNIQUE,
    is_capital  boolean  NOT NULL DEFAULT false,
    sort_order  smallint NOT NULL
);

-- Település (KSH helységnévtár) vagy budapesti kerület.
CREATE TABLE locality (
    id               integer  PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
    county_id        smallint NOT NULL REFERENCES county(id),
    name             text     NOT NULL,              -- "Szeged", "XI. kerület"
    kind             text     NOT NULL CHECK (kind IN ('town', 'village', 'district')),
    district_number  smallint CHECK (district_number BETWEEN 1 AND 23),
    ksh_code         text     UNIQUE,
    UNIQUE (id, county_id),                          -- összetett FK-khoz: a település a megadott megyében van
    UNIQUE (county_id, name),
    CHECK ((kind = 'district') = (district_number IS NOT NULL))
);

CREATE TABLE public_holiday (
    day   date PRIMARY KEY,
    name  text NOT NULL
);

-- =====================================================================
-- Szereplők
-- =====================================================================

-- Közös szülő: minden, ami gyógyszertárban és gyógyszerészben közös.
-- A pharmacy és a pharmacist azonosítója a party.id (nincs saját azonosítójuk).
-- kind: melyik szerep; a (id, kind) összetett FK garantálja, hogy a gyerek sor a megfelelő típusú partyhoz tartozik.
-- Ahol bármelyik fél lehet, party_id-ra hivatkozunk; ahol csak az egyik, pharmacy_id-ra / pharmacist_id-ra.
CREATE TABLE party (
    id                  bigint      PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
    kind                text        NOT NULL CHECK (kind IN ('pharmacy', 'pharmacist')),
    username            citext      UNIQUE,              -- NULL = nem regisztrált (csak gyógyszertárnál lehet)
    registered_at       timestamptz,
    display_name        text        NOT NULL,            -- gyógyszertár neve / gyógyszerész teljes neve
    phone               text,
    email               citext,
    notification_email  citext,
    created_at          timestamptz NOT NULL DEFAULT now(),
    updated_at          timestamptz NOT NULL DEFAULT now(),
    UNIQUE (id, kind),
    CHECK ((username IS NULL) = (registered_at IS NULL)),
    CHECK (username IS NULL OR phone IS NOT NULL),                                   -- regisztráltnál kötelező telefon
    CHECK (kind <> 'pharmacist' OR (username IS NOT NULL AND email IS NOT NULL))     -- gyógyszerész mindig regisztrált, e-maillel
);
CREATE INDEX party_kind_idx ON party (kind);

-- Gyógyszertár. Nem regisztrált, ha a party.username NULL (patikalistából importálva).
CREATE TABLE pharmacy (
    id                  bigint      PRIMARY KEY,
    kind                text        NOT NULL DEFAULT 'pharmacy' CHECK (kind = 'pharmacy'),
    hph_customer_code   text        UNIQUE,
    pharmacy_type       text        NOT NULL CHECK (pharmacy_type IN ('public', 'branch', 'dispensary')),
    county_id           smallint    NOT NULL REFERENCES county(id),
    locality_id         integer,
    postal_code         text        CHECK (postal_code ~ '^[0-9]{4}$'),
    street_address      text,
    contact_name        text,                            -- regisztráltnál kötelező (alkalmazásszabály)
    FOREIGN KEY (id, kind) REFERENCES party(id, kind) ON DELETE CASCADE,
    FOREIGN KEY (locality_id, county_id) REFERENCES locality(id, county_id)
);
CREATE INDEX pharmacy_county_idx   ON pharmacy (county_id);
CREATE INDEX pharmacy_locality_idx ON pharmacy (locality_id);

-- Gyógyszerész.
CREATE TABLE pharmacist (
    id                   bigint      PRIMARY KEY,
    kind                 text        NOT NULL DEFAULT 'pharmacist' CHECK (kind = 'pharmacist'),
    bio                  text        CHECK (char_length(bio) <= 2000),
    years_of_experience  smallint    CHECK (years_of_experience BETWEEN 0 AND 70),
    is_locum             boolean     NOT NULL DEFAULT true,   -- helyettesítést vállal (Helyettes)
    is_open_to_job       boolean     NOT NULL DEFAULT false,  -- főállást keres
    is_private           boolean     NOT NULL DEFAULT false,  -- Privát profil
    hourly_rate_huf      integer     CHECK (hourly_rate_huf > 0),  -- NULL = telefonos egyeztetés
    employment_form      text        CHECK (employment_form IN ('invoicing', 'simplified')),
    FOREIGN KEY (id, kind) REFERENCES party(id, kind) ON DELETE CASCADE
);

-- Terület: egy sor = egész megye (locality_id IS NULL) vagy egy település / kerület.
CREATE TABLE pharmacist_area (
    id             bigint   PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
    pharmacist_id  bigint   NOT NULL REFERENCES pharmacist(id) ON DELETE CASCADE,
    county_id      smallint NOT NULL REFERENCES county(id),
    locality_id    integer,
    FOREIGN KEY (locality_id, county_id) REFERENCES locality(id, county_id)
);
CREATE UNIQUE INDEX pharmacist_area_whole_county_uq ON pharmacist_area (pharmacist_id, county_id) WHERE locality_id IS NULL;
CREATE UNIQUE INDEX pharmacist_area_locality_uq     ON pharmacist_area (pharmacist_id, locality_id) WHERE locality_id IS NOT NULL;
CREATE INDEX pharmacist_area_county_idx   ON pharmacist_area (county_id);
CREATE INDEX pharmacist_area_locality_idx ON pharmacist_area (locality_id);

-- =====================================================================
-- Helyettesítés
-- Idősáv: slot_type a címke (DE/DU/EN/UG), start_time/end_time mindig kitöltve
-- (az alkalmazás a típus alapértelmezésével tölti, ha a felhasználó nem adott meg órát).
-- end_time <= start_time = másnapra átnyúlik (jellemzően ügyelet).
-- period: generált, ütközésvizsgálathoz.
-- =====================================================================

CREATE TABLE availability (
    id             bigint   PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
    pharmacist_id  bigint   NOT NULL REFERENCES pharmacist(id) ON DELETE CASCADE,
    day            date     NOT NULL,
    slot_type      text     NOT NULL CHECK (slot_type IN ('morning', 'afternoon', 'full_day', 'night_duty')),
    start_time     time     NOT NULL,
    end_time       time     NOT NULL CHECK (end_time <> start_time),
    period         tsrange  GENERATED ALWAYS AS (
                       tsrange(day + start_time,
                               CASE WHEN end_time <= start_time THEN (day + 1) + end_time ELSE day + end_time END,
                               '[)')) STORED,
    created_at     timestamptz NOT NULL DEFAULT now(),
    -- Egy napra több elérhetőség is lehet, de nem fedhetik egymást.
    EXCLUDE USING gist (pharmacist_id WITH =, period WITH &&)
);
CREATE INDEX availability_day_idx ON availability (day);

-- Igény. Állapota (nyitott / függő / foglalt) származtatott; törléskor deleted_at.
CREATE TABLE need (
    id           bigint   PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
    pharmacy_id  bigint   NOT NULL REFERENCES pharmacy(id),
    day          date     NOT NULL,
    slot_type    text     NOT NULL CHECK (slot_type IN ('morning', 'afternoon', 'full_day', 'night_duty')),
    start_time   time     NOT NULL,
    end_time     time     NOT NULL CHECK (end_time <> start_time),
    period       tsrange  GENERATED ALWAYS AS (
                     tsrange(day + start_time,
                             CASE WHEN end_time <= start_time THEN (day + 1) + end_time ELSE day + end_time END,
                             '[)')) STORED,
    created_at   timestamptz NOT NULL DEFAULT now(),
    deleted_at   timestamptz
);
CREATE INDEX need_pharmacy_day_idx ON need (pharmacy_id, day) WHERE deleted_at IS NULL;

-- Foglalási kérés.
CREATE TABLE booking_request (
    id             bigint      PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
    need_id        bigint      NOT NULL REFERENCES need(id),
    pharmacist_id  bigint      NOT NULL REFERENCES pharmacist(id),
    status         text        NOT NULL DEFAULT 'pending'
                               CHECK (status IN ('pending', 'accepted', 'declined', 'withdrawn', 'superseded')),
                               -- superseded: automatikusan elutasítva, mert a helyettes egy ütköző másik kérést fogadott el
    note           text        CHECK (char_length(note) <= 500),   -- a gyógyszertár rövid megjegyzése
    created_at     timestamptz NOT NULL DEFAULT now(),
    resolved_at    timestamptz,
    CHECK ((status = 'pending') = (resolved_at IS NULL)),
    UNIQUE (id, need_id, pharmacist_id)
);
-- Egy igényhez egyszerre csak egy függő kérés.
CREATE UNIQUE INDEX booking_request_one_pending_uq ON booking_request (need_id) WHERE status = 'pending';
CREATE INDEX booking_request_pharmacist_idx ON booking_request (pharmacist_id, status);

-- Foglalás = elfogadott kérés. Az időszak az igényből másolódik (ütközésvizsgálathoz kell helyben).
CREATE TABLE booking (
    id             bigint      PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
    request_id     bigint      NOT NULL UNIQUE,
    need_id        bigint      NOT NULL,
    pharmacist_id  bigint      NOT NULL,
    period         tsrange     NOT NULL,
    status         text        NOT NULL DEFAULT 'confirmed' CHECK (status IN ('confirmed', 'cancelled')),
    created_at     timestamptz NOT NULL DEFAULT now(),
    cancelled_at   timestamptz,
    cancelled_by   text        CHECK (cancelled_by IN ('pharmacy', 'pharmacist')),
    FOREIGN KEY (request_id, need_id, pharmacist_id) REFERENCES booking_request(id, need_id, pharmacist_id),
    CHECK ((status = 'cancelled') = (cancelled_at IS NOT NULL AND cancelled_by IS NOT NULL)),
    -- Egy helyettesnek nem lehet két, időben átfedő visszaigazolt foglalása.
    EXCLUDE USING gist (pharmacist_id WITH =, period WITH &&) WHERE (status = 'confirmed')
);
-- Egy igénynek legfeljebb egy visszaigazolt foglalása.
CREATE UNIQUE INDEX booking_one_confirmed_per_need_uq ON booking (need_id) WHERE status = 'confirmed';
CREATE INDEX booking_pharmacist_idx ON booking (pharmacist_id);

-- Kapcsolat: az első visszaigazolt foglaláskor jön létre, utána megmarad.
CREATE TABLE connection (
    pharmacy_id       bigint      NOT NULL REFERENCES pharmacy(id),
    pharmacist_id     bigint      NOT NULL REFERENCES pharmacist(id),
    first_booking_id  bigint      NOT NULL REFERENCES booking(id),
    created_at        timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (pharmacy_id, pharmacist_id)
);
CREATE INDEX connection_pharmacist_idx ON connection (pharmacist_id);

-- Értékelés: foglalásonként irányonként egy.
CREATE TABLE review (
    id          bigint      PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
    booking_id  bigint      NOT NULL REFERENCES booking(id),
    direction   text        NOT NULL CHECK (direction IN ('pharmacy_to_pharmacist', 'pharmacist_to_pharmacy')),
    stars       smallint    NOT NULL CHECK (stars BETWEEN 1 AND 5),
    text        text        CHECK (char_length(text) <= 2000),
    created_at  timestamptz NOT NULL DEFAULT now(),
    UNIQUE (booking_id, direction)
);

-- =====================================================================
-- Hirdetések (közös életciklus: draft / active / closed; "lejárt" = active és expires_at < now())
-- =====================================================================

CREATE TABLE job_posting (
    id             bigint      PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
    pharmacy_id    bigint      NOT NULL REFERENCES pharmacy(id),
    job_title      text        NOT NULL CHECK (job_title IN ('pharmacist', 'head_pharmacist', 'deputy_head_pharmacist')),
    weekly_hours   smallint    NOT NULL CHECK (weekly_hours BETWEEN 4 AND 48),
    county_id      smallint    NOT NULL REFERENCES county(id),
    locality_id    integer,
    salary_text    text,                               -- NULL = megegyezés szerint
    start_date     date        NOT NULL,
    description    text        NOT NULL CHECK (char_length(description) <= 2000),
    status         text        NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'active', 'closed')),
    published_at   timestamptz,
    expires_at     timestamptz,
    created_at     timestamptz NOT NULL DEFAULT now(),
    updated_at     timestamptz NOT NULL DEFAULT now(),
    FOREIGN KEY (locality_id, county_id) REFERENCES locality(id, county_id),
    CHECK (status = 'draft' OR (published_at IS NOT NULL AND expires_at IS NOT NULL))
);
CREATE INDEX job_posting_public_idx ON job_posting (status, expires_at, county_id);

CREATE TABLE job_application (
    id              bigint      PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
    job_posting_id  bigint      NOT NULL REFERENCES job_posting(id),
    pharmacist_id   bigint      NOT NULL REFERENCES pharmacist(id),
    status          text        NOT NULL DEFAULT 'submitted'
                                CHECK (status IN ('submitted', 'viewed', 'rejected', 'hired')),
    created_at      timestamptz NOT NULL DEFAULT now(),
    updated_at      timestamptz NOT NULL DEFAULT now(),
    UNIQUE (job_posting_id, pharmacist_id)
);
CREATE INDEX job_application_pharmacist_idx ON job_application (pharmacist_id);

-- Eladási hirdetés. Piszkozatban csak a cím kötelező, publikáláskor a többi (CHECK lent).
CREATE TABLE sale_listing (
    id                    bigint      PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
    pharmacy_id           bigint      NOT NULL REFERENCES pharmacy(id),
    title                 text        NOT NULL CHECK (char_length(title) <= 200),
    listing_kind          text        NOT NULL DEFAULT 'sale' CHECK (listing_kind IN ('sale', 'lease')),
    pharmacy_type         text        CHECK (pharmacy_type IN ('public', 'branch', 'dispensary')),
    county_id             smallint    REFERENCES county(id),
    locality_id           integer,
    postal_code           text        CHECK (postal_code ~ '^[0-9]{4}$'),
    street_address        text,
    show_exact_address    boolean     NOT NULL DEFAULT false,
    show_county_only      boolean     NOT NULL DEFAULT false,
    floor_area_sqm        integer     CHECK (floor_area_sqm > 0),
    staff_count           smallint    CHECK (staff_count >= 0),
    opening_hours         text,
    net_monthly_revenue_huf bigint    CHECK (net_monthly_revenue_huf > 0),
    asking_price_huf      bigint      CHECK (asking_price_huf > 0),    -- NULL = ár megegyezés szerint
    property_tenure       text        CHECK (property_tenure IN ('rented', 'owned')),
    monthly_rent_huf      bigint      CHECK (monthly_rent_huf > 0),
    property_area_sqm     integer     CHECK (property_area_sqm > 0),
    includes_apartment    boolean     NOT NULL DEFAULT false,
    handover_date         date,
    description           text        CHECK (char_length(description) <= 2000),
    contact_name          text,
    contact_phone         text,
    contact_email         citext,
    notification_email    citext,
    is_anonymous          boolean     NOT NULL DEFAULT false,
    terms_accepted_at     timestamptz,
    status                text        NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'active', 'closed')),
    closed_successfully   boolean,                       -- lezáráskor: sikeres ügylet volt-e
    published_at          timestamptz,
    expires_at            timestamptz,
    created_at            timestamptz NOT NULL DEFAULT now(),
    updated_at            timestamptz NOT NULL DEFAULT now(),
    FOREIGN KEY (locality_id, county_id) REFERENCES locality(id, county_id),
    CHECK (status = 'draft' OR (
        pharmacy_type IS NOT NULL AND county_id IS NOT NULL
        AND net_monthly_revenue_huf IS NOT NULL AND description IS NOT NULL
        AND contact_name IS NOT NULL AND contact_phone IS NOT NULL AND contact_email IS NOT NULL
        AND terms_accepted_at IS NOT NULL AND published_at IS NOT NULL AND expires_at IS NOT NULL)),
    CHECK ((status = 'closed') = (closed_successfully IS NOT NULL))
);
CREATE INDEX sale_listing_public_idx ON sale_listing (status, expires_at, county_id);
CREATE INDEX sale_listing_owner_idx  ON sale_listing (pharmacy_id);

-- Apróhirdetés: gyógyszertár és gyógyszerész is feladhatja.
CREATE TABLE classified_ad (
    id                bigint      PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
    owner_party_id    bigint      NOT NULL REFERENCES party(id),
    category          text        NOT NULL CHECK (category IN ('furniture', 'equipment', 'service', 'other')),
    offer_kind        text        NOT NULL CHECK (offer_kind IN ('offer', 'wanted')),
    title             text        NOT NULL CHECK (char_length(title) <= 200),
    description       text        NOT NULL CHECK (char_length(description) <= 2000),
    price_huf         bigint      CHECK (price_huf >= 0),       -- NULL = nincs megadva
    county_id         smallint    NOT NULL REFERENCES county(id),
    locality_id       integer,
    contact_name      text,
    contact_phone     text        NOT NULL,
    successful_deals  integer     NOT NULL DEFAULT 0 CHECK (successful_deals >= 0),
    status            text        NOT NULL DEFAULT 'active' CHECK (status IN ('draft', 'active', 'closed')),
    published_at      timestamptz,
    expires_at        timestamptz,
    created_at        timestamptz NOT NULL DEFAULT now(),
    updated_at        timestamptz NOT NULL DEFAULT now(),
    FOREIGN KEY (locality_id, county_id) REFERENCES locality(id, county_id),
    CHECK (status = 'draft' OR (published_at IS NOT NULL AND expires_at IS NOT NULL))
);
CREATE INDEX classified_ad_public_idx           ON classified_ad (status, expires_at, category, county_id);
CREATE INDEX classified_ad_owner_idx ON classified_ad (owner_party_id);

-- Kép: eladási hirdetéshez (max 10) vagy apróhirdetéshez (max 5); a darabszám-korlát alkalmazásszabály.
CREATE TABLE listing_image (
    id                bigint      PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
    sale_listing_id   bigint      REFERENCES sale_listing(id) ON DELETE CASCADE,
    classified_ad_id  bigint      REFERENCES classified_ad(id) ON DELETE CASCADE,
    storage_key       text        NOT NULL UNIQUE,              -- objektumkulcs a Bucketben
    content_type      text        NOT NULL CHECK (content_type IN ('image/jpeg', 'image/png', 'image/webp')),
    byte_size         integer     NOT NULL CHECK (byte_size BETWEEN 1 AND 10485760),
    position          smallint    NOT NULL CHECK (position >= 0),
    is_cover          boolean     NOT NULL DEFAULT false,
    created_at        timestamptz NOT NULL DEFAULT now(),
    CHECK (num_nonnulls(sale_listing_id, classified_ad_id) = 1)
);
CREATE UNIQUE INDEX listing_image_sale_pos_uq   ON listing_image (sale_listing_id, position)  WHERE sale_listing_id IS NOT NULL;
CREATE UNIQUE INDEX listing_image_ad_pos_uq     ON listing_image (classified_ad_id, position) WHERE classified_ad_id IS NOT NULL;
CREATE UNIQUE INDEX listing_image_sale_cover_uq ON listing_image (sale_listing_id)  WHERE is_cover AND sale_listing_id IS NOT NULL;
CREATE UNIQUE INDEX listing_image_ad_cover_uq   ON listing_image (classified_ad_id) WHERE is_cover AND classified_ad_id IS NOT NULL;

-- =====================================================================
-- Üzenetek, értesítések, e-mail
-- =====================================================================

-- Üzenetszál: egy gyógyszertár és egy gyógyszerész között egy.
CREATE TABLE message_thread (
    id                       bigint      PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
    pharmacy_id              bigint      NOT NULL REFERENCES pharmacy(id),
    pharmacist_id            bigint      NOT NULL REFERENCES pharmacist(id),
    pharmacy_last_read_at    timestamptz,
    pharmacist_last_read_at  timestamptz,
    last_message_at          timestamptz,
    created_at               timestamptz NOT NULL DEFAULT now(),
    UNIQUE (pharmacy_id, pharmacist_id)
);
CREATE INDEX message_thread_pharmacist_idx ON message_thread (pharmacist_id);

-- Üzenet; a küldő a szál egyik oldala; opcionálisan legfeljebb egy dologra hivatkozik.
CREATE TABLE message (
    id                     bigint      PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
    thread_id              bigint      NOT NULL REFERENCES message_thread(id) ON DELETE CASCADE,
    sender                 text        NOT NULL CHECK (sender IN ('pharmacy', 'pharmacist')),
    body                   text        NOT NULL CHECK (char_length(body) BETWEEN 1 AND 5000),
    about_booking_id       bigint      REFERENCES booking(id),
    about_job_posting_id   bigint      REFERENCES job_posting(id),
    about_sale_listing_id  bigint      REFERENCES sale_listing(id),
    about_classified_ad_id bigint      REFERENCES classified_ad(id),
    created_at             timestamptz NOT NULL DEFAULT now(),
    CHECK (num_nonnulls(about_booking_id, about_job_posting_id, about_sale_listing_id, about_classified_ad_id) <= 1)
);
CREATE INDEX message_thread_created_idx ON message (thread_id, created_at);

-- Alkalmazáson belüli értesítés (harang).
CREATE TABLE notification (
    id                  bigint      PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
    recipient_party_id  bigint      NOT NULL REFERENCES party(id) ON DELETE CASCADE,
    kind                text        NOT NULL,          -- pl. 'booking_request_received', 'booking_cancelled'
    text                text        NOT NULL,
    link_path           text,                          -- frontend útvonal, pl. '/foglalasok'
    created_at          timestamptz NOT NULL DEFAULT now(),
    read_at             timestamptz
);
CREATE INDEX notification_unread_idx ON notification (recipient_party_id, created_at) WHERE read_at IS NULL;

-- Kimenő e-mailek; az első verzió csak ide ír, nem küld.
CREATE TABLE email_outbox (
    id                  bigint      PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
    recipient_party_id  bigint      REFERENCES party(id) ON DELETE SET NULL,   -- NULL = nem félhez kötött levél
    notification_id     bigint      REFERENCES notification(id) ON DELETE SET NULL,
    to_email            citext      NOT NULL,
    subject             text        NOT NULL,
    body_text           text        NOT NULL,
    body_html           text,
    created_at          timestamptz NOT NULL DEFAULT now(),
    sent_at             timestamptz,
    last_error          text
);
CREATE INDEX email_outbox_unsent_idx ON email_outbox (created_at) WHERE sent_at IS NULL;

-- =====================================================================
-- Infrastruktúra
-- =====================================================================

-- ASP.NET Core Data Protection kulcsok (a belépési cookie titkosításához; Railway-en az újratelepítés túléléséhez).
CREATE TABLE data_protection_key (
    id             integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
    friendly_name  text    NOT NULL UNIQUE,
    xml            text    NOT NULL
);

-- =====================================================================
-- Nézetek (származtatott értékek)
-- =====================================================================

-- Pont: ledolgozott (lezárult, visszaigazolt) foglalási órák, 1 pont óránként.
CREATE VIEW pharmacist_points AS
SELECT p.id AS pharmacist_id,
       COALESCE(floor(sum(extract(epoch FROM upper(b.period) - lower(b.period)) / 3600)), 0)::integer AS points
FROM pharmacist p
LEFT JOIN booking b ON b.pharmacist_id = p.id AND b.status = 'confirmed' AND upper(b.period) <= localtimestamp
GROUP BY p.id;

CREATE VIEW pharmacist_rating AS
SELECT b.pharmacist_id, round(avg(r.stars), 2) AS avg_stars, count(*)::integer AS review_count
FROM review r JOIN booking b ON b.id = r.booking_id
WHERE r.direction = 'pharmacy_to_pharmacist'
GROUP BY b.pharmacist_id;

CREATE VIEW pharmacy_rating AS
SELECT n.pharmacy_id, round(avg(r.stars), 2) AS avg_stars, count(*)::integer AS review_count
FROM review r JOIN booking b ON b.id = r.booking_id JOIN need n ON n.id = b.need_id
WHERE r.direction = 'pharmacist_to_pharmacy'
GROUP BY n.pharmacy_id;

-- Igény származtatott állapota.
CREATE VIEW need_status AS
SELECT n.id AS need_id,
       CASE WHEN EXISTS (SELECT 1 FROM booking b WHERE b.need_id = n.id AND b.status = 'confirmed') THEN 'booked'
            WHEN EXISTS (SELECT 1 FROM booking_request q WHERE q.need_id = n.id AND q.status = 'pending') THEN 'pending'
            ELSE 'open' END AS status
FROM need n
WHERE n.deleted_at IS NULL;

-- Toplista: csak nyilvános (nem privát) helyettesek.
CREATE VIEW toplist AS
SELECT p.id AS pharmacist_id, pa.display_name AS full_name, pt.points, pr.avg_stars, COALESCE(pr.review_count, 0) AS review_count
FROM pharmacist p
JOIN party pa ON pa.id = p.id
JOIN pharmacist_points pt ON pt.pharmacist_id = p.id
LEFT JOIN pharmacist_rating pr ON pr.pharmacist_id = p.id
WHERE p.is_locum AND NOT p.is_private;

-- =====================================================================
-- Törzsadat-alapértékek (a településeket a KSH-importáló tölti)
-- =====================================================================

INSERT INTO county (id, name, is_capital, sort_order) VALUES
 (1,'Budapest',true,0),(2,'Bács-Kiskun',false,1),(3,'Baranya',false,2),(4,'Békés',false,3),
 (5,'Borsod-Abaúj-Zemplén',false,4),(6,'Csongrád-Csanád',false,5),(7,'Fejér',false,6),(8,'Győr-Moson-Sopron',false,7),
 (9,'Hajdú-Bihar',false,8),(10,'Heves',false,9),(11,'Jász-Nagykun-Szolnok',false,10),(12,'Komárom-Esztergom',false,11),
 (13,'Nógrád',false,12),(14,'Pest',false,13),(15,'Somogy',false,14),(16,'Szabolcs-Szatmár-Bereg',false,15),
 (17,'Tolna',false,16),(18,'Vas',false,17),(19,'Veszprém',false,18),(20,'Zala',false,19);

INSERT INTO locality (county_id, name, kind, district_number)
SELECT 1, r || '. kerület', 'district', n
FROM unnest(ARRAY['I','II','III','IV','V','VI','VII','VIII','IX','X','XI','XII','XIII','XIV','XV','XVI',
                  'XVII','XVIII','XIX','XX','XXI','XXII','XXIII']) WITH ORDINALITY AS t(r, n);

-- migrate:down
-- Az első migráció nem visszavonható; üres adatbázisból indulunk újra.
