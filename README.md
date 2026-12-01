# Saluberrimus

Applicazione per cercare farmaci per nome o principio attivo e consultare le
informazioni di rimborsabilità. Il progetto comprende un frontend statico
servito da NGINX, un'API NestJS e un database PostgreSQL alimentato
dall'ingestor Python.

## Requisiti

- Docker Engine
- Docker Compose v2
- I file `classeA.csv`, `classeC.csv`, `classeH.csv`, `trasparenza.csv` e
  `carenti.csv` nella cartella `ingestor/`

## Avvio con Docker Compose

Il file `application/.env.example` contiene le credenziali locali di esempio.
Se `application/.env` non esiste, crealo copiando il file di esempio:

```bash
cp -n application/.env.example application/.env
```

Avvia tutti i servizi dalla radice del progetto:

```bash
docker compose --env-file application/.env up --build
```

Compose avvia PostgreSQL, attende che sia pronto, esegue l'ingestor e poi avvia
l'API e il frontend. All'avvio dell'ingestor, la tabella `farmaci` viene
troncata e ricaricata dai CSV.

- Frontend: <http://localhost:8080>
- API: <http://localhost:3000>
- Elenco regioni: <http://localhost:3000/regioni>
- Ricerca: `GET /farmaci?nome=aspirina&regione=Lazio`
- Farmaci equivalenti: `GET /farmaci/equivalenti?gruppo=N4B&classe=A`

Per fermare i container mantenendo i dati PostgreSQL:

```bash
docker compose down
```

Per eseguire nuovamente l'ingestor mentre lo stack è attivo:

```bash
docker compose --env-file application/.env run --rm ingestor
```

L'ingestor tronca e ricarica `farmaci`: eseguirlo consapevolmente. Per
cancellare anche il volume PostgreSQL si può usare `docker compose down -v`.

## Servizi e configurazione

- `postgres`: PostgreSQL, con dati persistiti nel volume `postgres_data`.
- `ingestor`: legge i CSV locali; per la classe A usa i prezzi di
  `trasparenza.csv` per AIC e ripiega sui prezzi disponibili in
  `classeA.csv`. Segna `carente` in base agli AIC presenti in `carenti.csv`;
  importa il gruppo di equivalenza dai CSV di classe A e H, lasciandolo vuoto
  per C, che non lo contiene. Per la classe C confronta l'AIC abbreviato come
  prefisso. Le classi H e C mantengono le rispettive regole per i prezzi.
- `application`: API NestJS sulla porta 3000. I parametri `DB_*` provengono
  da `application/.env`; Compose imposta `DB_HOST=postgres` all'interno dei
  container.
- `frontend`: file statici serviti da NGINX sulla porta 8080. Il browser
  raggiunge l'API tramite `http://localhost:3000`.

Non inserire credenziali reali nei file tracciati da Git. Le credenziali di
esempio sono solo per sviluppo locale; usare valori sicuri negli ambienti
condivisi o di produzione.

## Avvio senza Docker

Assicurati che `application/.env` esista, poi avvia solo PostgreSQL tramite
Compose:

```bash
cp -n application/.env.example application/.env
docker compose --env-file application/.env up -d postgres
```

In un terminale, installa le dipendenze ed esegui l'ingestor:

```bash
python3 -m venv ingestor/.venv
ingestor/.venv/bin/pip install -r ingestor/requirements.txt
cd ingestor
.venv/bin/python ingest.py
```

Poi avvia l'API:

```bash
cd application
npm ci
npm run start:dev
```

Per servire il frontend statico, in un altro terminale:

```bash
cd frontend
python3 -m http.server 8080
```

Anche l'esecuzione locale dell'ingestor tronca e ricarica la tabella `farmaci`.
