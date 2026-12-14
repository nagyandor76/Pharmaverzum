-- migrate:up

-- Végzettség: gyógyszerész vagy szakasszisztens; a felület mindkettőnek ugyanúgy működik.
ALTER TABLE pharmacist
    ADD COLUMN qualification text NOT NULL DEFAULT 'pharmacist'
        CHECK (qualification IN ('pharmacist', 'assistant'));

-- Álláskereső mezőinek láthatósága (csak is_open_to_job = true mellett számít):
--   'public'  = mindenki (vendég is)
--   'members' = csak belépett felhasználók
--   'hidden'  = senki
-- A telefonszám és az e-mail nem lehet nyilvános. A név mindig látszik (vendégnek rövidítve).
ALTER TABLE pharmacist
    ADD COLUMN job_show_experience text NOT NULL DEFAULT 'public'
        CHECK (job_show_experience IN ('public', 'members', 'hidden')),
    ADD COLUMN job_show_bio        text NOT NULL DEFAULT 'public'
        CHECK (job_show_bio        IN ('public', 'members', 'hidden')),
    ADD COLUMN job_show_area       text NOT NULL DEFAULT 'public'
        CHECK (job_show_area       IN ('public', 'members', 'hidden')),
    ADD COLUMN job_show_phone      text NOT NULL DEFAULT 'members'
        CHECK (job_show_phone      IN ('members', 'hidden')),
    ADD COLUMN job_show_email      text NOT NULL DEFAULT 'members'
        CHECK (job_show_email      IN ('members', 'hidden'));

-- migrate:down
ALTER TABLE pharmacist
    DROP COLUMN job_show_email,
    DROP COLUMN job_show_phone,
    DROP COLUMN job_show_area,
    DROP COLUMN job_show_bio,
    DROP COLUMN job_show_experience,
    DROP COLUMN qualification;
