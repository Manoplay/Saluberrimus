<p align="center">
  <a href="http://nestjs.com/" target="blank"><img src="https://nestjs.com/img/logo-small.svg" width="200" alt="Nest Logo" /></a>
</p>

[circleci-image]: https://img.shields.io/circleci/build/github/nestjs/nest/master?token=abc123def456
[circleci-url]: https://circleci.com/gh/nestjs/nest

  <p align="center">A progressive <a href="http://nodejs.org" target="_blank">Node.js</a> framework for building efficient and scalable server-side applications.</p>
    <p align="center">
<a href="https://www.npmjs.com/~nestjscore" target="_blank"><img src="https://img.shields.io/npm/v/@nestjs/core.svg" alt="NPM Version" /></a>
<a href="https://www.npmjs.com/~nestjscore" target="_blank"><img src="https://img.shields.io/npm/l/@nestjs/core.svg" alt="Package License" /></a>
<a href="https://www.npmjs.com/~nestjscore" target="_blank"><img src="https://img.shields.io/npm/dm/@nestjs/common.svg" alt="NPM Downloads" /></a>
<a href="https://circleci.com/gh/nestjs/nest" target="_blank"><img src="https://img.shields.io/circleci/build/github/nestjs/nest/master" alt="CircleCI" /></a>
<a href="https://coveralls.io/github/nestjs/nest?branch=master" target="_blank"><img src="https://coveralls.io/repos/github/nestjs/nest/badge.svg?branch=master#9" alt="Coverage" /></a>
<a href="https://discord.gg/G7Qnnhy" target="_blank"><img src="https://img.shields.io/badge/discord-online-brightgreen.svg" alt="Discord"/></a>
<a href="https://opencollective.com/nest#backer" target="_blank"><img src="https://opencollective.com/nest/backers/badge.svg" alt="Backers on Open Collective" /></a>
<a href="https://opencollective.com/nest#sponsor" target="_blank"><img src="https://opencollective.com/nest/sponsors/badge.svg" alt="Sponsors on Open Collective" /></a>
  <a href="https://paypal.me/kamilmysliwiec" target="_blank"><img src="https://img.shields.io/badge/Donate-PayPal-ff3f59.svg"/></a>
    <a href="https://opencollective.com/nest#sponsor"  target="_blank"><img src="https://img.shields.io/badge/Support%20us-Open%20Collective-41B883.svg" alt="Support us"></a>
  <a href="https://twitter.com/nestframework" target="_blank"><img src="https://img.shields.io/twitter/follow/nestframework.svg?style=social&label=Follow"></a>
</p>
  <!--[![Backers on Open Collective](https://opencollective.com/nest/backers/badge.svg)](https://opencollective.com/nest#backer)
  [![Sponsors on Open Collective](https://opencollective.com/nest/sponsors/badge.svg)](https://opencollective.com/nest#sponsor)-->

## Description

[Nest](https://github.com/nestjs/nest) framework TypeScript starter repository.

## Installation

```bash
$ npm install
```

## Database

The application reads PostgreSQL settings from `application/.env`. Copy
`.env.example` to `.env` and set `DB_HOST`, `DB_PORT`, `DB_USERNAME`,
`DB_PASSWORD`, and `DB_DATABASE`. The example credentials match the local
`docker-compose.yml`. Synchronization is disabled and application connections
default to read-only transactions.

`farmaci` stores `nome`, the internal `regione_nome` key, `aic`, prices,
`classe`, `principio_attivo`, `fornitura`, `carente`, `note`, and the nullable
`gruppo_equivalenza` code. Region metadata is stored separately in `regioni`.

Search medicines by a case-insensitive partial match on `nome` or
`principio_attivo`. The available region names are returned by:

```http
GET /regioni
```

`GET /regioni` returns the sorted list of region names available for searching.
The frontend loads this list for its region autocomplete and rejects values
that are not present in the response.

Retrieve members of an equivalence group with:

```http
GET /farmaci/equivalenti?gruppo=N4B&classe=A&nome=Aspirina
```

The endpoint returns medicines ordered by the non-negative difference between
public and reference prices, ascending. A missing or zero reference price
means a difference of zero; rows whose difference cannot be calculated appear
last. The frontend shows the difference as the exempt cost and adds the
selected region's base ticket for the non-exempt cost. It excludes the
currently displayed medicine and only shows the button when another medicine
is available in the group.

Search for medicines in a region with:

```http
GET /farmaci?nome=aspirina&regione=Lazio
```

Both `nome` and `regione` are required. The response wraps region metadata and
the matching medicines; each medicine uses a regional override when present,
otherwise its AIFA record:

```json
{
  "regione": {
    "nome": "Lazio",
    "costoTicketBase": null,
    "urlProntuario": null,
    "costoTicketEsenti": null,
    "noteRegionali": null
  },
  "farmaci": []
}
```

If no metadata row exists for the requested region, the API returns this
placeholder shape with empty metadata fields. The `regioni` table stores
`nome`, `costo_ticket_base`, `url_prontuario`, `costo_ticket_esenti`, and
`note_regionali`.

## AIFA ingestor

The ingestor in `../ingestor` reads `classeA.csv`, `classeC.csv`,
`classeH.csv`, `trasparenza.csv`, and `carenti.csv` from its own directory,
creates or migrates `regioni` and `farmaci`, then replaces the contents of
`farmaci` in one PostgreSQL transaction. It preserves region metadata and
seeds the special AIFA region.
It does not download the CSV files. It uses
`DB_HOST`, `DB_PORT`, `DB_USERNAME`, `DB_PASSWORD`, and `DB_DATABASE` from
`application/.env`. The database user must be allowed to create the table when
it does not exist, alter the existing schema, truncate `farmaci`, and insert
rows. In production, run ingestion with a database role that has these write
permissions; the NestJS application itself uses read-only transactions.

Run it from the workspace root with:

```bash
cd ingestor
python -m venv .venv
. .venv/bin/activate
pip install -r requirements.txt
python ingest.py
```

Class A reference and public prices are taken only from `trasparenza.csv`,
matched by AIC (ignoring leading zeroes). Missing or conflicting values fall
back to the corresponding price in `classeA.csv`; values unavailable in both
sources are stored as `NULL`. Class H prices continue to come from
`classeH.csv`; class C prices remain `NULL`. The `carente` field is set by
matching each medicine's AIC against `carenti.csv`; class C's abbreviated AIC
is matched as a prefix of the full shortage-list AIC.
Class H oxygen prices marked per cubic metre are stored as numeric values, with
`Prezzi espressi in €/m³` recorded in `note`.
Equivalence group codes are imported from the class A and H CSV files; class C
has no such column. The ingestor adds `gruppo_equivalenza` to existing database
tables before performing its normal truncate-and-reload of `farmaci`.

The static frontend in `../frontend` calls `http://localhost:3000` by default.
To use another API host, set `data-api-base-url` on the `<html>` element in
`frontend/index.html`. It sends both `nome` and `regione` to the API, calculates
the non-exempt total as the regional base ticket plus the positive difference
between public and reference prices. The adjacent `?` dialog shows the exempt
cost as that price difference (in green), alongside the non-exempt cost and its
price breakdown.

## Running the app

```bash
# development
$ npm run start

# watch mode
$ npm run start:dev

# production mode
$ npm run start:prod
```

## Test

```bash
# unit tests
$ npm run test

# e2e tests
$ npm run test:e2e

# test coverage
$ npm run test:cov
```

## Support

Nest is an MIT-licensed open source project. It can grow thanks to the sponsors and support by the amazing backers. If you'd like to join them, please [read more here](https://docs.nestjs.com/support).

## Stay in touch

- Author - [Kamil Myśliwiec](https://kamilmysliwiec.com)
- Website - [https://nestjs.com](https://nestjs.com/)
- Twitter - [@nestframework](https://twitter.com/nestframework)

## License

Nest is [MIT licensed](LICENSE).
