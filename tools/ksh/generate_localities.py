"""KSH helységnévtár (xlsx) -> SQL migráció a locality táblához.

Forrás: https://www.ksh.hu/apps/hntr.egyeb?p_lang=HU&p_sablon=LETOLTES
        (pl. https://www.ksh.hu/docs/helysegnevtar/hnt_letoltes_2026.xlsx)

Használat:
    python -I tools/ksh/generate_localities.py <hnt_letoltes_YYYY.xlsx> <kimenet.sql>

A budapesti kerületek már az első migrációban szerepelnek; itt csak a KSH-kódjuk töltődik ki.
"""
import sys
import openpyxl

COUNTY_IDS = {
    'Budapest': 1, 'Bács-Kiskun': 2, 'Baranya': 3, 'Békés': 4, 'Borsod-Abaúj-Zemplén': 5,
    'Csongrád-Csanád': 6, 'Fejér': 7, 'Győr-Moson-Sopron': 8, 'Hajdú-Bihar': 9, 'Heves': 10,
    'Jász-Nagykun-Szolnok': 11, 'Komárom-Esztergom': 12, 'Nógrád': 13, 'Pest': 14, 'Somogy': 15,
    'Szabolcs-Szatmár-Bereg': 16, 'Tolna': 17, 'Vas': 18, 'Veszprém': 19, 'Zala': 20,
}
TOWN = {'város', 'megyei jogú város', 'megyeszékhely, megyei jogú város'}
VILLAGE = {'község', 'nagyközség'}


def q(s: str) -> str:
    return "'" + s.replace("'", "''") + "'"


def main(src: str, out: str) -> None:
    ws = openpyxl.load_workbook(src, read_only=True).worksheets[0]
    title = ws.title
    settlements, districts, seen = [], [], set()
    for r in ws.iter_rows(min_row=4, values_only=True):
        name, code, status, county = r[0], r[1], (r[2] or '').strip(), r[3]
        if not name or not code:
            continue
        if status == 'fővárosi kerület':
            districts.append((int(name.split()[1].rstrip('.')), code))
            continue
        if status == 'főváros':
            continue
        if status in TOWN:
            kind = 'town'
        elif status in VILLAGE:
            kind = 'village'
        else:
            raise SystemExit(f'Ismeretlen jogállás: {status!r} ({name})')
        cid = COUNTY_IDS[county]
        key = (cid, name)
        if key in seen:
            raise SystemExit(f'Ismétlődő név a megyében: {name} ({county})')
        seen.add(key)
        settlements.append((cid, name, kind, code))

    assert len(districts) == 23, len(districts)
    lines = [
        '-- migrate:up',
        f'-- KSH helységnévtár, munkalap: {title}. Generálta: tools/ksh/generate_localities.py',
        f'-- {len(settlements)} település + 23 budapesti kerület KSH-kódja.',
        '',
        'INSERT INTO locality (county_id, name, kind, ksh_code) VALUES',
        ',\n'.join(f' ({c}, {q(n)}, {q(k)}, {q(code)})' for c, n, k, code in sorted(settlements)) + ';',
        '',
        'UPDATE locality l SET ksh_code = v.code',
        'FROM (VALUES',
        ',\n'.join(f' ({n}, {q(code)})' for n, code in sorted(districts)),
        ') AS v(n, code)',
        'WHERE l.county_id = 1 AND l.district_number = v.n;',
        '',
        '-- migrate:down',
        "DELETE FROM locality WHERE kind <> 'district';",
        'UPDATE locality SET ksh_code = NULL WHERE kind = \'district\';',
        '',
    ]
    with open(out, 'w', encoding='utf-8', newline='\n') as f:
        f.write('\n'.join(lines))
    print(f'{len(settlements)} település -> {out}')


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2])
