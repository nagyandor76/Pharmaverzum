# Dapper és kézzel írt PostgreSQL-séma, ORM és code-first helyett

Az adatmodellt fejlesztés előtt külön, SQL-szinten akarjuk átnézni és jóváhagyni, ezért a séma a forrás: kézzel írt, verziózott SQL-migrációk (Railway-kompatibilis PostgreSQL), és a C# backend Dapperrel, kézzel írt SQL-lel éri el. Nem használunk EF Core-t és code-first migrációt, így a séma nem a C# osztályokból következik, és a lekérdezések (pl. időintervallum-átfedés, területi szűrés) közvetlenül PostgreSQL-funkciókat használhatnak.
