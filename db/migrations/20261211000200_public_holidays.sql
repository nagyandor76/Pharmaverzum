-- migrate:up
-- Magyarországi munkaszüneti napok (naptár-megjelenítéshez). Évente bővítendő.
INSERT INTO public_holiday (day, name) VALUES
 ('2026-12-24', 'Szenteste'), ('2026-12-25', 'Karácsony'), ('2026-12-26', 'Karácsony'),
 ('2027-01-01', 'Újév'), ('2027-03-15', 'Nemzeti ünnep'), ('2027-03-26', 'Nagypéntek'),
 ('2027-03-28', 'Húsvét'), ('2027-03-29', 'Húsvéthétfő'), ('2027-05-01', 'A munka ünnepe'),
 ('2027-05-16', 'Pünkösd'), ('2027-05-17', 'Pünkösdhétfő'), ('2027-08-20', 'Államalapítás ünnepe'),
 ('2027-10-23', 'Nemzeti ünnep'), ('2027-11-01', 'Mindenszentek'), ('2027-12-24', 'Szenteste'),
 ('2027-12-25', 'Karácsony'), ('2027-12-26', 'Karácsony');

-- migrate:down
DELETE FROM public_holiday WHERE day BETWEEN '2026-12-24' AND '2027-12-26';
