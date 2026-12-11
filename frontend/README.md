# Pharmaverzum – frontend

Next.js 16 renderréteg. Indítás és környezeti változók: a [gyökér README](../README.md).

- `src/proxy.ts`: az `/api/*` kéréseket futásidőben továbbítja az `API_INTERNAL_URL` címre.
- `src/lib/server-api.ts`: szerveroldali API-hívás a böngésző sütijével.
- `src/lib/client-api.ts`, `useApi`, `useAction`: kliensoldali hívások.
- A stílus a prototípusból jön ([globals.css](src/app/globals.css)).
