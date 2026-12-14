-- Demóadat: a kattintható prototípus (Prototipus/src/pharmaverzum-demo.src.html, seed()) adatai.
-- Csak fejlesztői / teszt / demó környezetbe!
--
-- Dátumok: a prototípus "mai napja" 2026-11-28. Minden prototípus-dátum annyival tolódik, hogy ez a
-- betöltés napja legyen (pg_temp.pd / pg_temp.pts), így a bemutató forgatókönyve mindig friss.
--   pl. prototípus dec. 15. (vegyes egyezések napja) = betöltés + 17 nap.
-- A szabad idő a prototípus saját véletlengenerátorával (rng(1000+i*77)) számolt, napra pontos másolat.
-- Pontok és értékelések: a prototípus "alappontjait" (basePoints) és foglaláshoz nem kötött értékeléseit
-- korábbi, teljesített helyettesítésekkel tükrözzük (az adatmodellben a pont = ledolgozott óra, és
-- értékelés csak foglaláshoz tartozhat). Képek nincsenek (a Bucket üres).
--
-- Belépés (csak felhasználónév):
--   gyógyszertár: szentanna, kigyo, aranyeso, remeny, zoldkereszt, kamilla, harsfa, platan, napfeny, rabaparti, levendula, tolgyfa, csillagvirag, szivhang
--   gyógyszerész: kovacs.eszter, szabo.peter, toth.anna, horvath.bence, nagy.reka, varga.zoltan, kiss.dora, molnar.adam, farkas.lilla

BEGIN;

-- Prototípus-dátum → valós dátum
CREATE FUNCTION pg_temp.pd(d date) RETURNS date LANGUAGE sql IMMUTABLE
    AS $$ SELECT d + (current_date - date '2026-11-28') $$;
CREATE FUNCTION pg_temp.pts(t timestamp) RETURNS timestamptz LANGUAGE sql STABLE
    AS $$ SELECT (t + (current_date - date '2026-11-28') * interval '1 day') AT TIME ZONE 'Europe/Budapest' $$;
-- "dec. 18." formátum (prototípus fmtShort)
CREATE FUNCTION pg_temp.hshort(d date) RETURNS text LANGUAGE sql IMMUTABLE
    AS $$ SELECT (ARRAY['jan.','febr.','márc.','ápr.','máj.','jún.','júl.','aug.','szept.','okt.','nov.','dec.'])[extract(month FROM d)::int]
                 || ' ' || extract(day FROM d)::int || '.' $$;

-- ---------------------------------------------------------------- szereplők
INSERT INTO party (id, kind, username, registered_at, display_name, phone, email)
OVERRIDING SYSTEM VALUE VALUES
 (1,  'pharmacy', 'szentanna',    now(), 'Szent Anna Gyógyszertár', '+36 1 555 0101',  'szentanna@example.hu'),
 (2,  'pharmacy', 'kigyo',        now(), 'Kígyó Patika',            '+36 23 555 0102', 'kigyo@example.hu'),
 (3,  'pharmacy', 'aranyeso',     now(), 'Aranyeső Patika',         '+36 23 555 0103', 'aranyeso@example.hu'),
 (4,  'pharmacy', 'remeny',       now(), 'Remény Gyógyszertár',     '+36 1 555 0104',  'remeny@example.hu'),
 (5,  'pharmacy', 'zoldkereszt',  now(), 'Zöldkereszt Patika',      '+36 1 555 0105',  'zoldkereszt@example.hu'),
 (6,  'pharmacy', 'kamilla',      now(), 'Kamilla Patika',          '+36 26 555 0106', 'kamilla@example.hu'),
 (7,  'pharmacy', 'harsfa',       now(), 'Hársfa Gyógyszertár',     '+36 28 555 0107', 'harsfa@example.hu'),
 (8,  'pharmacy', 'platan',       now(), 'Platán Patika',           '+36 22 555 0108', 'platan@example.hu'),
 (9,  'pharmacy', 'napfeny',      now(), 'Napfény Gyógyszertár',    '+36 52 555 0109', 'napfeny@example.hu'),
 (10, 'pharmacy', 'rabaparti',    now(), 'Rábaparti Patika',        '+36 96 555 0110', 'rabaparti@example.hu'),
 (11, 'pharmacy', 'levendula',    now(), 'Levendula Patika',        '+36 62 555 0111', 'levendula@example.hu'),
 (12, 'pharmacy', 'tolgyfa',      now(), 'Tölgyfa Gyógyszertár',    '+36 72 555 0112', 'tolgyfa@example.hu'),
 (13, 'pharmacy', 'csillagvirag', now(), 'Csillagvirág Patika',     '+36 76 555 0113', 'csillagvirag@example.hu'),
 (14, 'pharmacy', 'szivhang',     now(), 'Szívhang Patika',         '+36 1 555 0114',  'szivhang@example.hu'),
 -- nem regisztrált gyógyszertár (patikalistából)
 (15, 'pharmacy', NULL, NULL, 'Margaréta Patika', NULL, NULL),
 (101, 'pharmacist', 'kovacs.eszter', now(), 'Dr. Kovács Eszter', '+36 30 555 2001', 'kovacs.eszter@example.hu'),
 (102, 'pharmacist', 'szabo.peter',   now(), 'Dr. Szabó Péter',   '+36 30 555 2002', 'szabo.peter@example.hu'),
 (103, 'pharmacist', 'toth.anna',     now(), 'Dr. Tóth Anna',     '+36 20 555 2003', 'toth.anna@example.hu'),
 (104, 'pharmacist', 'horvath.bence', now(), 'Dr. Horváth Bence', '+36 70 555 2004', 'horvath.bence@example.hu'),
 (105, 'pharmacist', 'nagy.reka',     now(), 'Dr. Nagy Réka',     '+36 30 555 2005', 'nagy.reka@example.hu'),
 (106, 'pharmacist', 'varga.zoltan',  now(), 'Dr. Varga Zoltán',  '+36 20 555 2006', 'varga.zoltan@example.hu'),
 (107, 'pharmacist', 'kiss.dora',     now(), 'Dr. Kiss Dóra',     '+36 30 555 2007', 'kiss.dora@example.hu'),
 (108, 'pharmacist', 'molnar.adam',   now(), 'Dr. Molnár Ádám',   '+36 70 555 2008', 'molnar.adam@example.hu'),
 (109, 'pharmacist', 'farkas.lilla',  now(), 'Dr. Farkas Lilla',  '+36 20 555 2009', 'farkas.lilla@example.hu');
SELECT setval(pg_get_serial_sequence('party', 'id'), 1000);

-- Helység keresése: Budapest kerület (szám) vagy megye + településnév
CREATE TEMP TABLE demo_place (pharmacy_id bigint, county text, place text, district smallint, postal_code text, street text, ptype text, contact text) ON COMMIT DROP;
INSERT INTO demo_place VALUES
 (1,  'Budapest', NULL, 11, '1114', 'Bartók Béla út 61.', 'public', 'Dr. Fekete Judit'),
 (2,  'Pest', 'Budaörs', NULL, '2040', 'Szabadság út 12.', 'public', 'Dr. Lengyel Tamás'),
 (3,  'Pest', 'Érd', NULL, '2030', 'Budai út 8.', 'public', 'Dr. Rác Edit'),
 (4,  'Budapest', NULL, 13, '1133', 'Váci út 70.', 'public', 'Dr. Bodnár Gergely'),
 (5,  'Budapest', NULL, 8, '1085', 'József krt. 30.', 'public', 'Dr. Simon Petra'),
 (6,  'Pest', 'Szentendre', NULL, '2000', 'Dumtsa J. u. 5.', 'branch', 'Dr. Kerekes Anna'),
 (7,  'Pest', 'Gödöllő', NULL, '2100', 'Kossuth L. u. 3.', 'public', 'Dr. Pintér Zsolt'),
 (8,  'Fejér', 'Székesfehérvár', NULL, '8000', 'Palotai út 4.', 'public', 'Dr. Gulyás Márta'),
 (9,  'Hajdú-Bihar', 'Debrecen', NULL, '4025', 'Piac u. 20.', 'public', 'Dr. Balogh István'),
 (10, 'Győr-Moson-Sopron', 'Győr', NULL, '9021', 'Baross G. út 9.', 'public', 'Dr. Takács Lívia'),
 (11, 'Csongrád-Csanád', 'Szeged', NULL, '6720', 'Kárász u. 2.', 'public', 'Dr. Fodor Kinga'),
 (12, 'Baranya', 'Pécs', NULL, '7621', 'Király u. 15.', 'public', 'Dr. Mészáros Ákos'),
 (13, 'Bács-Kiskun', 'Kecskemét', NULL, '6000', 'Rákóczi út 6.', 'branch', 'Dr. Szilágyi Bea'),
 (14, 'Budapest', NULL, 12, '1122', 'Városmajor u. 40.', 'public', 'Dr. Oláh Benedek'),
 (15, 'Budapest', NULL, 22, '1221', 'Kossuth L. u. 20.', 'public', NULL);

INSERT INTO pharmacy (id, pharmacy_type, county_id, locality_id, postal_code, street_address, contact_name)
SELECT d.pharmacy_id, d.ptype, c.id, l.id, d.postal_code, d.street, d.contact
FROM demo_place d
JOIN county c ON c.name = d.county
JOIN locality l ON l.county_id = c.id
               AND ((d.district IS NOT NULL AND l.district_number = d.district)
                 OR (d.district IS NULL AND l.name = d.place));

INSERT INTO pharmacist (id, bio, years_of_experience, is_locum, is_open_to_job, is_private, hourly_rate_huf, employment_form) VALUES
 (101, 'Tizenkét éve dolgozom közforgalmú gyógyszertárban, hat éve vállalok helyettesítést Budán. Pontos, megbízható, a vényfeldolgozó rendszereket magabiztosan használom.', 12, true, true, false, 6500, 'invoicing'),
 (102, 'Egész Budapesten vállalok helyettesítést, ügyeletet is.', 15, true, false, false, 7000, 'invoicing'),
 (103, 'Délutánonként és hétvégén vállalok helyettesítést Budán és Budaörsön.', 5, true, false, false, NULL, 'simplified'),
 (104, 'Fiatal gyógyszerész, rugalmas időbeosztással.', 2, true, true, false, 5800, 'simplified'),
 (105, 'Belvárosi patikákban helyettesítek, angolul és németül is beszélek.', 9, true, false, false, 6800, 'invoicing'),
 (106, 'Győr és környéke.', 20, true, false, false, 6200, 'invoicing'),
 (107, 'Debrecenben és Hajdúszoboszlón vállalok helyettesítést.', 7, true, true, false, NULL, 'invoicing'),
 (108, 'Dél-Buda és Fejér megye, hétvégi ügyeletet is vállalok.', 6, true, false, false, 6000, 'simplified'),
 (109, 'Pest megye északi része.', 10, true, false, false, 6400, 'invoicing');

-- Végzettség és álláskereső-láthatóság (a többi az alapértelmezés)
UPDATE pharmacist SET qualification = 'assistant' WHERE id = 109;
UPDATE pharmacist SET job_show_phone = 'hidden' WHERE id = 104;

-- ---------------------------------------------------------------- Terület
CREATE TEMP TABLE demo_area (pharmacist_id bigint, county text, place text, district smallint) ON COMMIT DROP;
INSERT INTO demo_area VALUES
 (101, 'Budapest', NULL, 11), (101, 'Budapest', NULL, 12), (101, 'Budapest', NULL, 22),
 (102, 'Budapest', NULL, NULL),
 (103, 'Budapest', NULL, 11), (103, 'Budapest', NULL, 12), (103, 'Budapest', NULL, 1), (103, 'Budapest', NULL, 2),
 (103, 'Pest', 'Budaörs', NULL), (103, 'Pest', 'Érd', NULL),
 (104, 'Budapest', NULL, NULL), (104, 'Pest', NULL, NULL),
 (105, 'Budapest', NULL, 5), (105, 'Budapest', NULL, 6), (105, 'Budapest', NULL, 7), (105, 'Budapest', NULL, 8),
 (106, 'Győr-Moson-Sopron', NULL, NULL),
 (107, 'Hajdú-Bihar', 'Debrecen', NULL), (107, 'Hajdú-Bihar', 'Hajdúszoboszló', NULL),
 (108, 'Budapest', NULL, 11), (108, 'Budapest', NULL, 22), (108, 'Fejér', NULL, NULL),
 (109, 'Pest', 'Gödöllő', NULL), (109, 'Pest', 'Vác', NULL), (109, 'Pest', 'Dunakeszi', NULL);

INSERT INTO pharmacist_area (pharmacist_id, county_id, locality_id)
SELECT a.pharmacist_id, c.id,
       (SELECT l.id FROM locality l
         WHERE l.county_id = c.id
           AND ((a.district IS NOT NULL AND l.district_number = a.district) OR (a.district IS NULL AND l.name = a.place)))
FROM demo_area a JOIN county c ON c.name = a.county;

-- ---------------------------------------------------------------- Elérhetőség (prototípus: dec. 1. – jan. 31.)
CREATE TEMP TABLE demo_avail (pharmacist_id bigint, day date, slot_type text, start_time time, end_time time) ON COMMIT DROP;
INSERT INTO demo_avail VALUES
 (101,'2026-12-03','full_day','08:00','20:00'), (101,'2026-12-04','afternoon','13:00','20:00'), (101,'2026-12-10','full_day','08:00','20:00'), (101,'2026-12-11','afternoon','13:00','20:00'), (101,'2026-12-17','full_day','08:00','20:00'),
 (101,'2026-12-18','full_day','08:00','20:00'), (102,'2026-12-03','full_day','08:00','20:00'), (102,'2026-12-04','night_duty','20:00','08:00'), (102,'2026-12-05','full_day','08:00','20:00'), (102,'2026-12-06','full_day','08:00','20:00'),
 (102,'2026-12-09','afternoon','13:00','20:00'), (102,'2026-12-15','full_day','08:00','20:00'), (102,'2026-12-19','full_day','08:00','20:00'), (102,'2026-12-21','full_day','08:00','20:00'), (102,'2026-12-25','morning','08:00','13:00'),
 (102,'2026-12-30','full_day','08:00','20:00'), (102,'2027-01-01','morning','08:00','13:00'), (102,'2027-01-02','afternoon','13:00','20:00'), (102,'2027-01-03','full_day','08:00','20:00'), (102,'2027-01-04','afternoon','13:00','20:00'),
 (102,'2027-01-06','night_duty','20:00','08:00'), (102,'2027-01-07','afternoon','13:00','20:00'), (102,'2027-01-08','afternoon','13:00','20:00'), (102,'2027-01-13','full_day','08:00','20:00'), (102,'2027-01-18','afternoon','13:00','20:00'),
 (102,'2027-01-21','afternoon','13:00','20:00'), (102,'2027-01-26','afternoon','13:00','20:00'), (102,'2027-01-27','full_day','08:00','20:00'), (103,'2026-12-12','night_duty','20:00','08:00'), (103,'2026-12-13','full_day','08:00','20:00'),
 (103,'2026-12-15','afternoon','14:00','19:00'), (103,'2026-12-19','morning','08:00','13:00'), (103,'2026-12-23','afternoon','13:00','20:00'), (103,'2026-12-25','full_day','08:00','20:00'), (103,'2026-12-27','morning','08:00','13:00'),
 (103,'2026-12-28','full_day','08:00','20:00'), (103,'2026-12-30','morning','08:00','13:00'), (103,'2027-01-04','morning','08:00','13:00'), (103,'2027-01-05','morning','08:00','13:00'), (103,'2027-01-06','afternoon','13:00','20:00'),
 (103,'2027-01-07','morning','08:00','13:00'), (103,'2027-01-08','full_day','08:00','20:00'), (103,'2027-01-09','full_day','08:00','20:00'), (103,'2027-01-11','afternoon','13:00','20:00'), (103,'2027-01-19','night_duty','20:00','08:00'),
 (103,'2027-01-23','full_day','08:00','20:00'), (103,'2027-01-24','night_duty','20:00','08:00'), (103,'2027-01-25','full_day','08:00','20:00'), (103,'2027-01-26','morning','08:00','13:00'), (103,'2027-01-27','morning','08:00','13:00'),
 (103,'2027-01-29','afternoon','13:00','20:00'), (103,'2027-01-31','morning','08:00','13:00'), (104,'2026-12-04','morning','08:00','13:00'), (104,'2026-12-05','night_duty','20:00','08:00'), (104,'2026-12-08','full_day','08:00','20:00'),
 (104,'2026-12-10','afternoon','13:00','20:00'), (104,'2026-12-11','afternoon','13:00','20:00'), (104,'2026-12-12','morning','08:00','13:00'), (104,'2026-12-14','afternoon','13:00','20:00'), (104,'2026-12-15','morning','08:00','13:00'),
 (104,'2026-12-19','morning','08:00','13:00'), (104,'2026-12-22','afternoon','13:00','20:00'), (104,'2026-12-24','morning','08:00','13:00'), (104,'2026-12-25','full_day','08:00','20:00'), (104,'2026-12-26','morning','08:00','13:00'),
 (104,'2026-12-30','full_day','08:00','20:00'), (104,'2027-01-02','morning','08:00','13:00'), (104,'2027-01-14','afternoon','13:00','20:00'), (104,'2027-01-19','afternoon','13:00','20:00'), (104,'2027-01-21','full_day','08:00','20:00'),
 (104,'2027-01-23','night_duty','20:00','08:00'), (104,'2027-01-24','full_day','08:00','20:00'), (104,'2027-01-28','afternoon','13:00','20:00'), (104,'2027-01-29','morning','08:00','13:00'), (104,'2027-01-31','afternoon','13:00','20:00'),
 (105,'2026-12-04','morning','08:00','13:00'), (105,'2026-12-06','night_duty','20:00','08:00'), (105,'2026-12-09','full_day','08:00','20:00'), (105,'2026-12-10','night_duty','20:00','08:00'), (105,'2026-12-12','morning','08:00','13:00'),
 (105,'2026-12-13','night_duty','20:00','08:00'), (105,'2026-12-15','full_day','08:00','20:00'), (105,'2026-12-17','morning','08:00','13:00'), (105,'2026-12-19','night_duty','20:00','08:00'), (105,'2026-12-29','full_day','08:00','20:00'),
 (105,'2026-12-30','afternoon','13:00','20:00'), (105,'2026-12-31','morning','08:00','13:00'), (105,'2027-01-03','night_duty','20:00','08:00'), (105,'2027-01-04','night_duty','20:00','08:00'), (105,'2027-01-16','full_day','08:00','20:00'),
 (105,'2027-01-20','afternoon','13:00','20:00'), (105,'2027-01-25','afternoon','13:00','20:00'), (105,'2027-01-26','full_day','08:00','20:00'), (105,'2027-01-27','full_day','08:00','20:00'), (105,'2027-01-30','night_duty','20:00','08:00'),
 (106,'2026-12-03','night_duty','20:00','08:00'), (106,'2026-12-05','full_day','08:00','20:00'), (106,'2026-12-07','afternoon','13:00','20:00'), (106,'2026-12-08','afternoon','13:00','20:00'), (106,'2026-12-10','afternoon','13:00','20:00'),
 (106,'2026-12-11','morning','08:00','13:00'), (106,'2026-12-12','night_duty','20:00','08:00'), (106,'2026-12-15','afternoon','13:00','20:00'), (106,'2026-12-18','morning','08:00','13:00'), (106,'2026-12-19','morning','08:00','13:00'),
 (106,'2026-12-20','afternoon','13:00','20:00'), (106,'2026-12-23','full_day','08:00','20:00'), (106,'2026-12-27','full_day','08:00','20:00'), (106,'2026-12-29','afternoon','13:00','20:00'), (106,'2027-01-03','morning','08:00','13:00'),
 (106,'2027-01-06','morning','08:00','13:00'), (106,'2027-01-07','night_duty','20:00','08:00'), (106,'2027-01-08','afternoon','13:00','20:00'), (106,'2027-01-09','afternoon','13:00','20:00'), (106,'2027-01-10','afternoon','13:00','20:00'),
 (106,'2027-01-14','night_duty','20:00','08:00'), (106,'2027-01-18','afternoon','13:00','20:00'), (106,'2027-01-19','full_day','08:00','20:00'), (106,'2027-01-23','morning','08:00','13:00'), (106,'2027-01-26','night_duty','20:00','08:00'),
 (106,'2027-01-30','full_day','08:00','20:00'), (107,'2026-12-08','afternoon','13:00','20:00'), (107,'2026-12-10','night_duty','20:00','08:00'), (107,'2026-12-18','night_duty','20:00','08:00'), (107,'2026-12-20','morning','08:00','13:00'),
 (107,'2026-12-22','afternoon','13:00','20:00'), (107,'2026-12-23','full_day','08:00','20:00'), (107,'2027-01-04','morning','08:00','13:00'), (107,'2027-01-07','night_duty','20:00','08:00'), (107,'2027-01-09','morning','08:00','13:00'),
 (107,'2027-01-10','full_day','08:00','20:00'), (107,'2027-01-11','afternoon','13:00','20:00'), (107,'2027-01-12','morning','08:00','13:00'), (107,'2027-01-18','afternoon','13:00','20:00'), (107,'2027-01-21','afternoon','13:00','20:00'),
 (107,'2027-01-23','morning','08:00','13:00'), (107,'2027-01-25','night_duty','20:00','08:00'), (107,'2027-01-27','morning','08:00','13:00'), (107,'2027-01-29','afternoon','13:00','20:00'), (108,'2026-12-05','full_day','08:00','20:00'),
 (108,'2026-12-10','full_day','08:00','20:00'), (108,'2026-12-11','morning','08:00','13:00'), (108,'2026-12-15','night_duty','20:00','08:00'), (108,'2026-12-18','morning','08:00','13:00'), (108,'2026-12-22','full_day','08:00','20:00'),
 (108,'2026-12-23','morning','08:00','13:00'), (108,'2026-12-24','afternoon','13:00','20:00'), (108,'2026-12-31','afternoon','13:00','20:00'), (108,'2027-01-01','full_day','08:00','20:00'), (108,'2027-01-02','morning','08:00','13:00'),
 (108,'2027-01-03','full_day','08:00','20:00'), (108,'2027-01-05','full_day','08:00','20:00'), (108,'2027-01-08','full_day','08:00','20:00'), (108,'2027-01-11','full_day','08:00','20:00'), (108,'2027-01-13','afternoon','13:00','20:00'),
 (108,'2027-01-14','night_duty','20:00','08:00'), (108,'2027-01-18','full_day','08:00','20:00'), (108,'2027-01-23','full_day','08:00','20:00'), (108,'2027-01-25','full_day','08:00','20:00'), (108,'2027-01-26','night_duty','20:00','08:00'),
 (108,'2027-01-28','afternoon','13:00','20:00'), (108,'2027-01-30','morning','08:00','13:00'), (109,'2026-12-03','full_day','08:00','20:00'), (109,'2026-12-07','afternoon','13:00','20:00'), (109,'2026-12-09','full_day','08:00','20:00'),
 (109,'2026-12-10','morning','08:00','13:00'), (109,'2026-12-13','night_duty','20:00','08:00'), (109,'2026-12-16','morning','08:00','13:00'), (109,'2026-12-18','morning','08:00','13:00'), (109,'2026-12-19','full_day','08:00','20:00'),
 (109,'2026-12-20','afternoon','13:00','20:00'), (109,'2026-12-24','full_day','08:00','20:00'), (109,'2026-12-25','morning','08:00','13:00'), (109,'2026-12-29','night_duty','20:00','08:00'), (109,'2027-01-01','morning','08:00','13:00'),
 (109,'2027-01-11','morning','08:00','13:00'), (109,'2027-01-12','morning','08:00','13:00'), (109,'2027-01-14','morning','08:00','13:00'), (109,'2027-01-18','morning','08:00','13:00'), (109,'2027-01-21','afternoon','13:00','20:00'),
 (109,'2027-01-22','afternoon','13:00','20:00'), (109,'2027-01-28','afternoon','13:00','20:00'), (109,'2027-01-31','morning','08:00','13:00');
INSERT INTO availability (pharmacist_id, day, slot_type, start_time, end_time)
SELECT pharmacist_id, pg_temp.pd(day), slot_type, start_time, end_time FROM demo_avail ORDER BY 1, 2;

-- ---------------------------------------------------------------- Igények, kérések, foglalások (prototípus n1–n6, r1–r5, b1–b3)
INSERT INTO need (id, pharmacy_id, day, slot_type, start_time, end_time, created_at) OVERRIDING SYSTEM VALUE VALUES
 (1, 1,  pg_temp.pd('2026-12-05'), 'morning',   '08:00', '13:00', pg_temp.pts('2026-11-19 10:00')),  -- foglalt: Szabó Péter
 (2, 1,  pg_temp.pd('2026-12-10'), 'full_day',  '08:00', '20:00', pg_temp.pts('2026-11-26 14:00')),  -- függő kérés: Molnár Ádám
 (3, 1,  pg_temp.pd('2026-11-20'), 'full_day',  '08:00', '20:00', pg_temp.pts('2026-11-09 10:00')),  -- teljesített: Tóth Anna
 (4, 2,  pg_temp.pd('2026-12-18'), 'afternoon', '13:00', '20:00', pg_temp.pts('2026-11-27 08:30')),  -- függő kérés: Kovács Eszter
 (5, 14, pg_temp.pd('2026-11-14'), 'full_day',  '08:00', '20:00', pg_temp.pts('2026-11-01 11:00')),  -- teljesített: Kovács Eszter
 (6, 1,  pg_temp.pd('2026-12-22'), 'afternoon', '13:00', '20:00', pg_temp.pts('2026-11-27 09:00'));  -- nyitott

INSERT INTO booking_request (id, need_id, pharmacist_id, status, created_at, resolved_at) OVERRIDING SYSTEM VALUE VALUES
 (1, 1, 102, 'accepted', pg_temp.pts('2026-11-20 09:12'), pg_temp.pts('2026-11-20 09:14')),
 (2, 2, 108, 'pending',  pg_temp.pts('2026-11-26 14:30'), NULL),
 (3, 3, 103, 'accepted', pg_temp.pts('2026-11-10 10:00'), pg_temp.pts('2026-11-10 12:00')),
 (4, 4, 101, 'pending',  pg_temp.pts('2026-11-27 08:45'), NULL),
 (5, 5, 101, 'accepted', pg_temp.pts('2026-11-02 11:20'), pg_temp.pts('2026-11-02 13:00'));

INSERT INTO booking (id, request_id, need_id, pharmacist_id, period, created_at) OVERRIDING SYSTEM VALUE
SELECT q.id, q.id, q.need_id, q.pharmacist_id, n.period, q.resolved_at
FROM booking_request q JOIN need n ON n.id = q.need_id
WHERE q.status = 'accepted';

-- ---------------------------------------------------------------- Korábbi helyettesítések (a prototípus alappontjai)
-- Gyógyszerészenként annyi teljesített egész napos (12 órás) foglalás, amennyi az alappontot kiadja (+1 rövidebb a maradékra),
-- azoknál a patikáknál, amelyek a prototípusban értékelték. Kb. 8 hónapra visszamenőleg, egyenletesen elosztva.
CREATE TEMP TABLE demo_history (pharmacist_id bigint, base_points int, pharmacies bigint[]) ON COMMIT DROP;
INSERT INTO demo_history VALUES
 (101,  640, ARRAY[4, 5]),     -- Kovács Eszter: Remény, Zöldkereszt
 (102, 1120, ARRAY[1, 4]),     -- Szabó Péter: Szent Anna, Remény
 (103,  310, ARRAY[2]),        -- Tóth Anna: Kígyó
 (104,  150, ARRAY[14]),       -- Horváth Bence: Szívhang
 (105,  520, ARRAY[5]),        -- Nagy Réka: Zöldkereszt
 (106,  890, ARRAY[10]),       -- Varga Zoltán: Rábaparti
 (107,  405, ARRAY[9]),        -- Kiss Dóra: Napfény
 (108,  280, ARRAY[8]),        -- Molnár Ádám: Platán
 (109,  600, ARRAY[7]);        -- Farkas Lilla: Hársfa

CREATE TEMP TABLE demo_hist_slot ON COMMIT DROP AS
SELECT 10000 + row_number() OVER (ORDER BY h.pharmacist_id, k) AS id,
       h.pharmacist_id,
       h.pharmacies[1 + k % array_length(h.pharmacies, 1)] AS pharmacy_id,
       pg_temp.pd('2026-11-07') - k * greatest(2, 240 / (h.base_points / 12 + 1)) AS day,
       CASE WHEN k < h.base_points / 12 THEN 12 ELSE h.base_points % 12 END AS hours
FROM demo_history h
CROSS JOIN LATERAL generate_series(0, h.base_points / 12) AS k
WHERE k < h.base_points / 12 OR h.base_points % 12 > 0;

INSERT INTO need (id, pharmacy_id, day, slot_type, start_time, end_time, created_at) OVERRIDING SYSTEM VALUE
SELECT id, pharmacy_id, day, CASE WHEN hours <= 5 THEN 'morning' ELSE 'full_day' END,
       time '08:00', time '08:00' + hours * interval '1 hour', (day - 7)::timestamp AT TIME ZONE 'Europe/Budapest'
FROM demo_hist_slot;

INSERT INTO booking_request (id, need_id, pharmacist_id, status, created_at, resolved_at) OVERRIDING SYSTEM VALUE
SELECT id, id, pharmacist_id, 'accepted',
       (day - 6)::timestamp AT TIME ZONE 'Europe/Budapest', (day - 6)::timestamp AT TIME ZONE 'Europe/Budapest' + interval '2 hours'
FROM demo_hist_slot;

INSERT INTO booking (id, request_id, need_id, pharmacist_id, period, created_at) OVERRIDING SYSTEM VALUE
SELECT s.id, s.id, s.id, s.pharmacist_id, n.period, (s.day - 6)::timestamp AT TIME ZONE 'Europe/Budapest' + interval '2 hours'
FROM demo_hist_slot s JOIN need n ON n.id = s.id;

SELECT setval(pg_get_serial_sequence('need', 'id'), 20000);
SELECT setval(pg_get_serial_sequence('booking_request', 'id'), 20000);
SELECT setval(pg_get_serial_sequence('booking', 'id'), 20000);

INSERT INTO connection (pharmacy_id, pharmacist_id, first_booking_id, created_at)
SELECT DISTINCT ON (n.pharmacy_id, b.pharmacist_id) n.pharmacy_id, b.pharmacist_id, b.id, b.created_at
FROM booking b JOIN need n ON n.id = b.need_id
ORDER BY n.pharmacy_id, b.pharmacist_id, lower(b.period);

-- ---------------------------------------------------------------- Értékelések (prototípus rv1–rv12)
-- Mindegyik az adott patika és gyógyszerész legutóbbi, az értékelés előtti teljesített foglalásához kötve.
CREATE TEMP TABLE demo_review (pharmacy_id bigint, pharmacist_id bigint, direction text, stars smallint, text text, ts timestamp) ON COMMIT DROP;
INSERT INTO demo_review VALUES
 (4,  101, 'pharmacy_to_pharmacist', 5, 'Pontos, alapos, a betegekkel nagyon türelmes. Bármikor hívjuk újra.', '2026-10-03 12:00'),
 (5,  101, 'pharmacy_to_pharmacist', 5, 'Gördülékeny együttműködés.', '2026-09-12 12:00'),
 (1,  102, 'pharmacy_to_pharmacist', 5, 'Nagy tapasztalat, önállóan dolgozik.', '2026-10-20 12:00'),
 (4,  102, 'pharmacy_to_pharmacist', 4, 'Rendben volt minden.', '2026-08-20 12:00'),
 (2,  103, 'pharmacy_to_pharmacist', 5, 'Kedves és precíz.', '2026-10-11 12:00'),
 (14, 104, 'pharmacy_to_pharmacist', 4, 'Gyorsan beletanult a rendszerünkbe.', '2026-10-01 12:00'),
 (5,  105, 'pharmacy_to_pharmacist', 5, 'Kiváló.', '2026-07-01 12:00'),
 (10, 106, 'pharmacy_to_pharmacist', 5, 'Megbízható, évek óta hívjuk.', '2026-06-01 12:00'),
 (9,  107, 'pharmacy_to_pharmacist', 4, 'Jól dolgozott.', '2026-05-01 12:00'),
 (8,  108, 'pharmacy_to_pharmacist', 3, 'Kicsit késett, de rendben.', '2026-09-01 12:00'),
 (7,  109, 'pharmacy_to_pharmacist', 5, 'Nagyon jó!', '2026-09-21 12:00'),
 (1,  102, 'pharmacist_to_pharmacy', 5, 'Jól szervezett patika, kedves csapat.', '2026-10-21 12:00');

INSERT INTO review (booking_id, direction, stars, text, created_at)
SELECT b.id, r.direction, r.stars, r.text, pg_temp.pts(r.ts)
FROM demo_review r
CROSS JOIN LATERAL (
    SELECT b.id FROM booking b JOIN need n ON n.id = b.need_id
    WHERE n.pharmacy_id = r.pharmacy_id AND b.pharmacist_id = r.pharmacist_id AND b.status = 'confirmed'
      AND upper(b.period) <= localtimestamp
    ORDER BY (lower(b.period) < pg_temp.pts(r.ts) AT TIME ZONE 'Europe/Budapest') DESC, lower(b.period) DESC
    LIMIT 1
) b;

-- ---------------------------------------------------------------- Álláshirdetések (prototípus j1–j6) és jelentkezések
CREATE TEMP TABLE demo_job (id bigint, pharmacy_id bigint, job_title text, county text, place text, district smallint,
                            weekly_hours smallint, salary_text text, start_date date, description text, created date) ON COMMIT DROP;
INSERT INTO demo_job VALUES
 (1, 4,  'pharmacist', 'Budapest', NULL, 13, 40, '850 000 – 950 000 Ft bruttó', '2027-01-15',
  'Forgalmas, megújult közforgalmú gyógyszertárunkba keresünk gyógyszerész kollégát teljes munkaidőben. Kétműszakos beosztás, szombatonként rotációban.', '2026-11-18'),
 (2, 2,  'head_pharmacist', 'Pest', 'Budaörs', NULL, 40, NULL, '2027-02-01',
  'Szakmai vezetőt keresünk hosszú távra. Szakgyógyszerészi képesítés előny.', '2026-11-12'),
 (3, 9,  'pharmacist', 'Hajdú-Bihar', 'Debrecen', NULL, 30, '620 000 Ft bruttó', '2026-12-15',
  'Részmunkaidős gyógyszerészi állás a belvárosban.', '2026-11-20'),
 (4, 10, 'deputy_head_pharmacist', 'Győr-Moson-Sopron', 'Győr', NULL, 40, '900 000 Ft-tól', '2027-01-03',
  'Vezető-helyettes gyógyszerészt keresünk családias csapatba.', '2026-11-08'),
 (5, 14, 'pharmacist', 'Budapest', NULL, 12, 40, NULL, '2027-01-01',
  'Hegyvidéki patikánkba keresünk gyógyszerészt. Rugalmas kezdés.', '2026-11-24'),
 (6, 1,  'pharmacist', 'Budapest', NULL, 11, 40, '880 000 – 980 000 Ft bruttó', '2027-02-01',
  'Bővülő csapatunkba keresünk gyógyszerészt teljes munkaidőben. Modern patikairányítási rendszer, támogató vezetés.', '2026-11-22');

INSERT INTO job_posting (id, pharmacy_id, job_title, weekly_hours, county_id, locality_id, salary_text, start_date, description,
                         status, published_at, expires_at, created_at, updated_at) OVERRIDING SYSTEM VALUE
SELECT j.id, j.pharmacy_id, j.job_title, j.weekly_hours, c.id,
       (SELECT l.id FROM locality l WHERE l.county_id = c.id
          AND ((j.district IS NOT NULL AND l.district_number = j.district) OR (j.district IS NULL AND l.name = j.place))),
       j.salary_text, pg_temp.pd(j.start_date), j.description,
       'active', pg_temp.pts(j.created + time '09:00'), pg_temp.pts(j.created + time '09:00') + interval '60 days',
       pg_temp.pts(j.created + time '09:00'), pg_temp.pts(j.created + time '09:00')
FROM demo_job j JOIN county c ON c.name = j.county;
SELECT setval(pg_get_serial_sequence('job_posting', 'id'), 1000);

INSERT INTO job_application (job_posting_id, pharmacist_id, created_at, updated_at) VALUES
 (2, 104, pg_temp.pts('2026-11-14 18:20'), pg_temp.pts('2026-11-14 18:20')),
 (6, 104, pg_temp.pts('2026-11-25 16:10'), pg_temp.pts('2026-11-25 16:10'));

-- ---------------------------------------------------------------- Eladó / kiadó patikák (prototípus s1–s5)
CREATE TEMP TABLE demo_sale (id bigint, pharmacy_id bigint, title text, listing_kind text, pharmacy_type text, county text, place text,
    district smallint, postal_code text, show_county_only boolean, floor_area_sqm int, staff_count smallint, opening_hours text,
    revenue bigint, price bigint, tenure text, rent bigint, property_sqm int, flat boolean, handover date, description text,
    contact_name text, contact_phone text, contact_email text, anonymous boolean, created date, expires date) ON COMMIT DROP;
INSERT INTO demo_sale VALUES
 (1, 8, 'Jól bejáratott közforgalmú patika a belvárosban', 'sale', 'public', 'Fejér', 'Székesfehérvár', NULL, '8000', false,
  140, 7, 'H–P 8–19, Szo 8–13', 24000000, 180000000, 'rented', 650000, NULL, false, '2027-03-01',
  'Harminc éve működő, stabil törzsvásárlói körrel rendelkező patika. Bérelt üzlethelyiség, hosszú távú bérleti szerződéssel. Négy gyógyszerész, három asszisztens.',
  'Dr. Gulyás Márta', '+36 22 555 0108', 'platan@example.hu', false, '2026-11-02', '2027-01-25'),
 -- névtelen hirdetés: a kapcsolattartó nem nyilvános, de az adatbázisban kötelező (a hirdető patika adatai)
 (2, 11, 'Fiókgyógyszertár ingatlannal együtt', 'sale', 'branch', 'Csongrád-Csanád', NULL, NULL, NULL, true,
  80, 3, 'H–P 8–16', 9500000, NULL, 'owned', NULL, 95, true, NULL,
  'Saját tulajdonú ingatlanban működő fiókgyógyszertár, emeleti lakással. Az ár megegyezés szerint.',
  'Dr. Fodor Kinga', '+36 62 555 0111', 'levendula@example.hu', true, '2026-11-15', '2027-02-15'),
 (3, 5, 'Budapesti patika forgalmas csomópontban', 'sale', 'public', 'Budapest', NULL, 8, '1085', false,
  110, 6, 'H–P 7–20, Szo–V 9–14', 31000000, 240000000, 'rented', 900000, NULL, false, '2027-06-01',
  'Kiemelkedő forgalmú, metróállomás közeli patika. Felújított, modern berendezés.',
  'Dr. Simon Petra', '+36 1 555 0105', 'zoldkereszt@example.hu', false, '2026-11-20', '2027-01-20'),
 (4, 12, 'Kisvárosi patika nyugdíjba vonulás miatt', 'sale', 'public', 'Baranya', 'Mohács', NULL, '7700', false,
  90, 4, 'H–P 8–18, Szo 8–12', 12500000, 85000000, 'owned', NULL, 120, false, '2027-04-01',
  'Stabil forgalmú, a település egyetlen patikája. Az ingatlan is megvásárolható.',
  'Dr. Mészáros Ákos', '+36 72 555 0112', 'tolgyfa@example.hu', false, '2026-10-28', '2027-01-28'),
 (5, 7, 'Pest megyei patika kiadó üzemeltetésre', 'lease', 'public', 'Pest', 'Vác', NULL, '2600', false,
  100, 5, 'H–P 8–19', 16000000, NULL, 'rented', 480000, NULL, false, '2027-01-15',
  'Működő patika üzemeltetésre kiadó. Feltételek megegyezés szerint.',
  'Dr. Pintér Zsolt', '+36 28 555 0107', 'harsfa@example.hu', false, '2026-11-25', '2027-02-25');

INSERT INTO sale_listing (id, pharmacy_id, title, listing_kind, pharmacy_type, county_id, locality_id, postal_code,
    show_exact_address, show_county_only, floor_area_sqm, staff_count, opening_hours, net_monthly_revenue_huf, asking_price_huf,
    property_tenure, monthly_rent_huf, property_area_sqm, includes_apartment, handover_date, description,
    contact_name, contact_phone, contact_email, is_anonymous, terms_accepted_at, status, published_at, expires_at, created_at, updated_at)
OVERRIDING SYSTEM VALUE
SELECT s.id, s.pharmacy_id, s.title, s.listing_kind, s.pharmacy_type, c.id,
       (SELECT l.id FROM locality l WHERE l.county_id = c.id
          AND ((s.district IS NOT NULL AND l.district_number = s.district) OR (s.district IS NULL AND l.name = s.place))),
       s.postal_code, false, s.show_county_only, s.floor_area_sqm, s.staff_count, s.opening_hours, s.revenue, s.price,
       s.tenure, s.rent, s.property_sqm, s.flat, pg_temp.pd(s.handover), s.description,
       s.contact_name, s.contact_phone, s.contact_email, s.anonymous,
       pg_temp.pts(s.created + time '10:00'), 'active', pg_temp.pts(s.created + time '10:00'), pg_temp.pts(s.expires + time '23:59'),
       pg_temp.pts(s.created + time '10:00'), pg_temp.pts(s.created + time '10:00')
FROM demo_sale s JOIN county c ON c.name = s.county;
SELECT setval(pg_get_serial_sequence('sale_listing', 'id'), 1000);

-- ---------------------------------------------------------------- Apróhirdetések (prototípus a1–a8)
CREATE TEMP TABLE demo_ad (id bigint, owner bigint, category text, offer_kind text, title text, description text, price bigint,
    county text, place text, district smallint, contact_name text, contact_phone text, created date, deals int) ON COMMIT DROP;
INSERT INTO demo_ad VALUES
 (1, 4,  'furniture', 'offer',  'Officina pult és fiókos szekrénysor',
  'Átépítés miatt eladó a teljes officina berendezés (pult, 2 db fiókos szekrénysor, polcok). Jó állapotú, 8 éves.', 1200000,
  'Budapest', NULL, 13, 'Dr. Bodnár Gergely', '+36 1 555 0104', '2026-11-21', 2),
 (2, 9,  'equipment', 'offer',  'Gyógyszerhűtő, 400 literes',
  'Hőmérséklet-naplózós gyógyszerhűtő, kalibrálva 2026 tavaszán.', 280000,
  'Hajdú-Bihar', 'Debrecen', NULL, 'Dr. Balogh István', '+36 52 555 0109', '2026-11-18', 0),
 (3, 14, 'service',   'wanted', 'Takarító céget keresünk heti 3 alkalomra',
  'Hegyvidéki patikánkba keresünk megbízható takarító céget, zárás utáni takarításra.', NULL,
  'Budapest', NULL, 12, 'Dr. Oláh Benedek', '+36 1 555 0114', '2026-11-23', 1),
 (4, 2,  'equipment', 'wanted', 'Használt tablettaszámláló gépet vennénk',
  'Jó állapotú, működő tablettaszámlálót keresünk.', NULL,
  'Pest', 'Budaörs', NULL, 'Dr. Lengyel Tamás', '+36 23 555 0102', '2026-11-19', 3),
 (5, 10, 'furniture', 'offer',  'Kirakati gondola, 4 db',
  'Fehér, üvegpolcos kirakati gondolák, darabonként is.', 45000,
  'Győr-Moson-Sopron', 'Győr', NULL, 'Dr. Takács Lívia', '+36 96 555 0110', '2026-11-10', 0),
 (6, 6,  'service',   'offer',  'Patikai kirakatdekoráció, szezonális',
  'Karácsonyi és tavaszi kirakatok tervezése és kivitelezése Pest megyében.', 60000,
  'Pest', 'Szentendre', NULL, 'Kerekes Anna', '+36 26 555 0106', '2026-11-26', 5),
 (7, 13, 'other',     'offer',  'Szakkönyvek, gyógyszerkönyvek',
  'Ph. Hg. VIII. kötetek és farmakológiai szakkönyvek egyben.', 30000,
  'Bács-Kiskun', 'Kecskemét', NULL, 'Dr. Szilágyi Bea', '+36 76 555 0113', '2026-11-05', 0),
 (8, 3,  'equipment', 'offer',  'Vérnyomásmérő állomás',
  'Ügyfélforgalmi vérnyomásmérő állomás, nyomtatóval.', 150000,
  'Pest', 'Érd', NULL, 'Dr. Rác Edit', '+36 23 555 0103', '2026-11-14', 1);

INSERT INTO classified_ad (id, owner_party_id, category, offer_kind, title, description, price_huf, county_id, locality_id,
    contact_name, contact_phone, successful_deals, status, published_at, expires_at, created_at, updated_at)
OVERRIDING SYSTEM VALUE
SELECT a.id, a.owner, a.category, a.offer_kind, a.title, a.description, a.price, c.id,
       (SELECT l.id FROM locality l WHERE l.county_id = c.id
          AND ((a.district IS NOT NULL AND l.district_number = a.district) OR (a.district IS NULL AND l.name = a.place))),
       a.contact_name, a.contact_phone, a.deals,
       'active', pg_temp.pts(a.created + time '11:00'), pg_temp.pts(a.created + time '11:00') + interval '60 days',
       pg_temp.pts(a.created + time '11:00'), pg_temp.pts(a.created + time '11:00')
FROM demo_ad a JOIN county c ON c.name = a.county;
SELECT setval(pg_get_serial_sequence('classified_ad', 'id'), 1000);

-- ---------------------------------------------------------------- Üzenetek (prototípus t1–t2)
INSERT INTO message_thread (id, pharmacy_id, pharmacist_id, last_message_at, pharmacy_last_read_at, pharmacist_last_read_at, created_at)
OVERRIDING SYSTEM VALUE VALUES
 (1, 1,  102, pg_temp.pts('2026-11-20 09:15'), NULL, pg_temp.pts('2026-11-20 09:15'), pg_temp.pts('2026-11-20 09:00')),
 (2, 14, 101, pg_temp.pts('2026-11-16 10:00'), pg_temp.pts('2026-11-16 10:00'), NULL, pg_temp.pts('2026-11-16 10:00'));
SELECT setval(pg_get_serial_sequence('message_thread', 'id'), 1000);

INSERT INTO message (thread_id, sender, body, about_booking_id, created_at) VALUES
 (1, 'pharmacy',   'Kedves Péter! ' || initcap(pg_temp.hshort(pg_temp.pd('2026-12-05'))) || ' délelőtt számíthatunk Önre?', 1, pg_temp.pts('2026-11-20 09:00')),
 (1, 'pharmacist', 'Igen, elfogadtam a kérést. 7:45-re ott leszek.', 1, pg_temp.pts('2026-11-20 09:15')),
 (2, 'pharmacy',   'Köszönjük a ' || (ARRAY['januári','februári','márciusi','áprilisi','májusi','júniusi','júliusi','augusztusi','szeptemberi','októberi','novemberi','decemberi'])[extract(month FROM pg_temp.pd('2026-11-14'))::int]
                   || ' helyettesítést! ' || (ARRAY['Januárban','Februárban','Márciusban','Áprilisban','Májusban','Júniusban','Júliusban','Augusztusban','Szeptemberben','Októberben','Novemberben','Decemberben'])[extract(month FROM pg_temp.pd('2027-01-14'))::int]
                   || ' is számítanánk Önre.', 5, pg_temp.pts('2026-11-16 10:00'));

-- ---------------------------------------------------------------- Értesítések
INSERT INTO notification (recipient_party_id, kind, text, link_path, created_at) VALUES
 (101, 'booking_request_received', 'Új foglalási kérés: Kígyó Patika, Budaörs – ' || pg_temp.hshort(pg_temp.pd('2026-12-18')) || ', délután', '/foglalasok', pg_temp.pts('2026-11-27 08:45')),
 (108, 'booking_request_received', 'Új foglalási kérés: Szent Anna Gyógyszertár – ' || pg_temp.hshort(pg_temp.pd('2026-12-10')) || ', egész nap', '/foglalasok', pg_temp.pts('2026-11-26 14:30')),
 (1,   'job_application_received', 'Új jelentkező az álláshirdetésére: Dr. Horváth Bence', '/allasok', pg_temp.pts('2026-11-25 16:10'));

COMMIT;
