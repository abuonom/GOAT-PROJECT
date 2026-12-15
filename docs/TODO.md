# TODO — Rework del sito

Lista di task da affrontare uno alla volta.

## 1. Nuova HOME pubblica con tab

- [x] HOME accessibile a tutti (senza login) con tab:
  - [x] **REGOLAMENTO**
  - [x] **ROSTER ATTUALI**
  - [x] **LOGIN**
- [x] Accesso a **LOGIN** → porta all'attuale sito (dashboard/area riservata)

**Note:** `proxy.ts` oggi reindirizza ogni path non pubblico a `/login`. Va aggiornato in modo che `/` e le pagine pubbliche siano accessibili senza autenticazione.

## 2. Tab REGOLAMENTO

- [x] Pagina con il regolamento completo
- [x] Contenuto: PDF da inviare più avanti (da trasformare in pagina web)

## 3. Tab ROSTER ATTUALI

- [x] Visualizzazione dei roster attuali nel gioco (accessibile a tutti)

## 4. GM Shop — revisione

- [x] Revisione del GM Shop: guadagno per fascia, attributi premium, 2 upgrade a stagione, cartellini 2K27 (vedi `docs/gm-shop.md`)
- [ ] Applicare sul DB, in ordine, `20260038_gm_shop_rework.sql` e `20260039_gm_shop_atomic.sql` PRIMA del deploy e verificare a campione i requisiti cartellini in gioco
- [ ] Inserire altezza/peso ai giocatori che ne sono senza (Dashboard → Altezza e peso) e decidere i cartellini 2K26 non più presenti
- Documentazione esistente: `docs/gm-shop.md`

## 5. Performance (in corso)

- [ ] Ridurre la lentezza generale del sito
- [ ] Analisi delle cause (query Supabase, numero di richieste, caricamento dati lato client, bundle, ecc.)
- Ipotesi da verificare: la lentezza dipende dalla tecnologia scelta oppure da come vengono caricati i dati.
