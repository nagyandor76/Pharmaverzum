---
status: superseded by ADR-0004
---

# Nyilvános oldalak: C# Razor HTML a robotoknak, React SPA az embereknek, Node SSR nélkül

A hirdetéseknek gyorsan meg kell jelenniük a Google-ben, és jól kell kinézniük Facebook-megosztáskor és AI-keresőkben; a Facebook és a legtöbb AI-robot nem futtat JavaScriptet, ezért a tartalomnak az első HTML-ben kell lennie. Ezt nem Node-alapú SSR-rel (Next.js / React Router framework mode) oldjuk meg, hanem az ASP.NET Core a nyilvános útvonalakon (eladó patika, állás, apróhirdetés, toplista) Razor sablonnal kitölti a `<head>`-et (title, description, canonical, og:, JSON-LD) és egy egyszerű tartalmi vázat a `#root`-ban, amit betöltés után a Vite + React Router SPA lecserél. Így egy szolgáltatás és egy backend-nyelv marad, az új hirdetés azonnal teljes HTML-t kap; az ára, hogy a nyilvános oldalak tartalma két sablonban (Razor + React) él.

## Consequences

- Mindenki ugyanazt a HTML-t kapja (nincs user-agent alapú elágazás), így nem minősül cloakingnak.
- A Razor és a React ugyanabból az API-modellből dolgozik; ha egy mező a Razorból kimarad, az SEO-veszteség, nem funkcionális hiba.
- A `sitemap.xml`-t a C# generálja az adatbázisból.
- Ha a két sablon karbantartása túl drága lesz, a kilépő út egy React Router framework mode / Next.js Node-szolgáltatás a C# API előtt.
