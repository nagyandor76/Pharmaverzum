# Next.js csak megjelenítésre, az üzleti backend C#

A nyilvános oldalaknak (eladó patika, állás, apróhirdetés, toplista) gyorsan kell megjelenniük a Google-ben, és jól kell kinézniük Facebook-megosztáskor és AI-keresőkben. Ezek a robotok (a Google kivételével) nem futtatnak JavaScriptet, ezért szerveroldali renderelés kell. A Razor vázas megoldást (ADR-0001) elvetettük, mert a nyilvános oldalak tartalma két sablonban élt volna. Helyette a frontend Next.js, szerveroldali rendereléssel, külön Railway szolgáltatásként. Az ASP.NET Core C# backend marad az egyetlen hely, ahol üzleti logika és adatbázis-hozzáférés van (Dapper, ADR-0003). **A Next.js soha nem nyúl közvetlenül az adatbázishoz vagy a Buckethez**: minden adatot a C# API-tól kér, a szerveroldali rendereléskor is.

## Consequences

- Két Railway szolgáltatás: Next.js (Node) és C# API, mellettük Postgres és Bucket. A Next.js a `/api` hívásokat a Railway privát hálózatán továbbítja a C# API-nak. A böngésző egy domaint lát, így a belépési cookie (ADR-0002) és a CORS nélküli működés megmarad. Szerveroldali rendereléskor a Next a bejövő cookie-t továbbadja a C# API-nak.
- A nyilvános részletoldalak minden kérésnél frissen renderelődnek, gyorsítótár nélkül, így egy új hirdetés azonnal megjelenik. A listaoldalak és a `sitemap.xml` legfeljebb néhány perces gyorsítótárat kapnak.
- A TypeScript-típusok a C# API OpenAPI-leírásából generálódnak, így a frontend és a backend szerződése nem csúszhat el.
- A Next.js kiváltható: ha később másik megjelenítő réteg kell, vagy a nagy rendszer közvetlenül a C# API-t használja, az üzleti logika érintetlen marad.
