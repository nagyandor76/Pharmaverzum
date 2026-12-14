# Pharmaverzum

A Hungaropharma online felülete gyógyszertárak és gyógyszerészek számára: helyettesítés szervezése, főállású munkahelyek betöltése, gyógyszertárak adásvétele és apróhirdetések.

## Szereplők

**Gyógyszertár**:
A platformon szereplő patika, és a nevében eljáró tulajdonos vagy vezető. Az egyik belépési szerep.
_Kerülendő_: patikus, megrendelő, patika tulajdonos (mint külön szerep)

**Gyógyszerész**:
Gyógyszerész vagy szakasszisztens végzettségű személy, aki helyettesítést vállal és/vagy főállást keres. A másik belépési szerep; egy profilban mindkét mód bekapcsolható.
_Kerülendő_: szakember, patikus, vállalkozó

**Végzettség**:
A gyógyszerész szerepű személy szakmai végzettsége: gyógyszerész vagy szakasszisztens. A felület mindkettőnek ugyanúgy működik.

**Helyettes**:
Az a gyógyszerész, akinél a helyettesítés vállalása be van kapcsolva.
_Kerülendő_: locum, beugró

**Vendég**:
Belépés nélküli látogató, aki csak a nyilvános tartalmat látja.

**Belépési mód**:
A felület három működési módja: vendég, gyógyszerész vagy gyógyszertár. Belépéskor a választott belépési gomb dönti el, melyik módban fut a felület; a belépés utáni felület a vendégfelület kiegészítése, nem külön alkalmazás.
_Kerülendő_: szerep (mint jogosultsági fogalom), irányítópult

**Nem regisztrált gyógyszertár**:
Hungaropharma-partnerpatika, amely szerepel a rendszer patikalistájában, de még nincs felhasználóneve, így senki nem léphet be a nevében. Amikor felhasználónevet kap, ez a gyógyszertár kel életre, nem jön létre új.
_Kerülendő_: partnerpatika (mint külön szereplő)

**Kapcsolat**:
Egy gyógyszertár és egy helyettes viszonya, amely az első visszaigazolt foglalással automatikusan létrejön.

**Privát profil**:
Olyan helyettes, aki nem jelenik meg a keresésben, a térképen és a toplistán; csak azok a gyógyszertárak látják és kérhetik fel, amelyekkel már kapcsolata van.

**Üzenetszál**:
Egy gyógyszertár és egy gyógyszerész között egyetlen, folyamatos beszélgetés (két gyógyszertár vagy két gyógyszerész között nincs); az egyes üzenetek opcionálisan hivatkozhatnak arra, amiről szólnak (pl. egy foglalásra vagy hirdetésre).

**Kapcsolattartó telefonszám**:
Kötelező adat a gyógyszertárnál és a gyógyszerésznél is; a részleteket (pl. az árat) a felek telefonon is egyeztethetik.

## Helyettesítés

**Terület**:
A megyék, városok és budapesti kerületek összessége, ahol a gyógyszerész helyettesítést vállal.
_Kerülendő_: körzet, régió

**Elérhetőség**:
A gyógyszerész által egy adott napra megadott szabad idősáv. Egy napra több, egymást nem fedő elérhetőség is megadható (pl. délelőtt és ügyelet), legfeljebb 3 hónapra előre.
_Kerülendő_: szabad kapacitás, szabadidő

**Idősáv típusa**:
Az elérhetőség vagy az igény jellege: délelőtt, délután, egész nap vagy ügyelet, opcionálisan pontos órákkal.

**Igény**:
A gyógyszertár által a naptárban kijelölt nap és idősáv, amikor helyettesítő gyógyszerészre van szüksége; legfeljebb 3 hónapra előre rögzíthető. Ha a napja foglalás nélkül elmúlik, betöltetlen.
_Kerülendő_: megrendelés, keresés

**Jelölt**:
Egy igényhez az a helyettes, akinek a területe lefedi a gyógyszertárat, és van az igénnyel teljesen vagy részben egyező elérhetősége, és ebben az időben nincs foglalása.
_Kerülendő_: találat, ajánlat

**Teljes egyezés**:
Olyan elérhetőség, amely időben teljesen lefedi az igényt, az idősáv típusától függetlenül.

**Részleges egyezés**:
Olyan elérhetőség, amely időben átfed az igénnyel, de nem fedi le teljesen.

**Foglalási kérés**:
A gyógyszertár megkeresése egyetlen helyettes felé egy igény betöltésére, opcionális rövid megjegyzéssel; ez a helyettesítés egyetlen kezdeményezési módja (a helyettes nem jelentkezik igényre). Csak az igény jelöltjének vagy olyan helyettesnek küldhető, akivel a gyógyszertárnak kapcsolata van. Egy igényhez egyszerre csak egy függő kérés tartozhat. A gyógyszerész elfogadja vagy elutasítja; a gyógyszertár bármikor visszavonhatja. Nem jár le, amíg az igény napja el nem múlik; ha addig függő marad, elmaradt. Ha a helyettes egy vele ütköző másik kérést elfogad, automatikusan elutasítottá válik.

**Foglalás**:
A helyettes által elfogadott foglalási kérés. Mindkét fél bármikor lemondhatja, határidő nélkül; ilyenkor a rendszer telefonos értesítést javasol. Teljesített, ha a vége elmúlt és nem mondták le. Egy helyettesnek nem lehet két, időben átfedő foglalása.

**Óradíj**:
A helyettes által megadható díj óránként; nem kötelező, és csak bejelentkezett gyógyszertárak látják. Ha nincs megadva, az ár telefonos egyeztetés szerinti. A rendszer ebből nem számol összeget.

**Foglalkoztatási forma**:
A gyógyszerész jogi formája helyettesítéskor: számlás (KFT vagy egyéni vállalkozó) vagy egyszerűsített foglalkoztatás.

## Állás

**Álláshirdetés**:
A gyógyszertár által meghirdetett főállású gyógyszerészi munkahely.

**Álláskereső**:
Az a gyógyszerész, aki jelezte, hogy nyitott főállásra. Ezzel nyilvánosan megjelenik az álláskeresők között; külön hirdetést nem ad fel.
_Kerülendő_: jelölt (az a helyettesítési igényhez illő helyettes), álláskereső hirdetés

**Jelentkezés**:
A gyógyszerész jelentkezése egy álláshirdetésre. A gyógyszertár megtekintheti, elutasíthatja vagy felvettnek jelölheti.

## Adásvétel és hirdetések

**Eladási hirdetés**:
Egy eladó gyógyszertárról szóló hirdetés; a nettó havi árbevétel kötelező adata.
_Kerülendő_: tesz-vesz (erre az apróhirdetés szolgál)

**Irányár**:
Az eladó által javasolt vételár; elhagyható, ilyenkor az ár megegyezés szerinti.

**Apróhirdetés**:
Patikai bútor, eszköz vagy szolgáltatás (pl. takarítás) kínálása vagy keresése.
_Kerülendő_: tesz-vesz

**Hirdetés állapota**:
Az álláshirdetés, az eladási hirdetés és az apróhirdetés közös életciklusa: piszkozat, aktív, lejárt vagy lezárt. Minden hirdetésnek van lejárata, amely meghosszabbítható.

## Értékelés

**Értékelés**:
1–5 csillag és szöveges vélemény egy teljesített foglalás után; a gyógyszertár és a helyettes kölcsönösen értékeli egymást, foglalásonként egyszer, a foglalás végétől számított 14 naptári napon belül. Utólag nem módosítható.

**Pont**:
A gyógyszerész ledolgozott helyettesítési óráiért kapott érték (1 pont óránként), a toplisták alapja.

**Sikeres ügylet**:
Lezárt adásvétel vagy apróhirdetés; ezek száma az eladó megbízhatósági mutatója, értékelés helyett.
