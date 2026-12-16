# Getting Started

## Prerequisites

- Node.js 22.12 or newer recommended
- Corepack
- PostgreSQL 15 or a compatible local PostgreSQL installation
- Yarn 4.19.0 , activated through Corepack

The project does not use Docker.

## Install

From the project root :

```bash
corepack enable
yarn install --immutable
```

## Environment

Copy `.env.example` to `.env` and adjust the values for the local machine :

```bash
cp -n .env.example .env
```

Replace `zelong` with your local PostgreSQL user in `DATABASE_URL` and
in the command below . Run it only if the database does not exist :

```bash
createdb -h 127.0.0.1 -U zelong software_final_dev
```

The API , Drizzle CLI , seed script , persistence verification , and Vite
development server load the project-root `.env` :

- `PORT` : API port , default `3000` .
- `HOST` : API bind address , default `127.0.0.1` .
- `VITE_API_URL` : API URL used by the web development build.
- `DATABASE_URL` : PostgreSQL connection string used by the API and Drizzle commands.

## Initialize Database

Run the migration on the first setup :

```bash
yarn workspace @software-final/api db:migrate
```

Seed one example device for manual acceptance if needed :

```bash
yarn workspace @software-final/api db:seed
```

Running the seed command again overwrites the current data for `SEED-PT-CT-001` .

## Start

Start the API :

```bash
yarn dev:api
```

The health endpoint is available at `http://127.0.0.1:3000/health` .

Start the web app in a second terminal :

```bash
yarn dev:web
```

The Vite development server prints its local URL when it starts. If `PORT` is
changed in `.env` , keep `VITE_API_URL` pointed at the same API address .

## Import files

The API accepts `.csv` , `.xlsx` , and `.xls` files at `POST /api/import` using
the multipart field name `file` .

The first row must contain these columns :

```text
productNo, productName, manufacturer, model, origin, productionDate,
inspectionAt, itemCode, grade, targetPoint, lowerBound, upperBound,
measuredValue
```

Each following row represents one experiment project. Multiple rows with the
same `productNo` are grouped into the same device by the application layer.
Dates must be ISO date strings , and measurement fields must be decimal
numbers. CSV files are read as UTF-8 , so Chinese device and manufacturer names
are preserved. The parser keeps the source spreadsheet row number and field
name for malformed rows.

File structure errors , such as an empty file , a missing header , a missing
required column , or an unsupported extension , return HTTP 400. A malformed
data row does not stop the remaining rows : valid rows are grouped by
`productNo` and saved , while invalid rows are returned in the response with
their row number , field , message , and readable `productNo` when available.

## Verify

Run the current workspace checks :

```bash
yarn typecheck
yarn test
yarn build
```

The API test checks `/health` . The domain package tests the current device rules . The persistence verification can be run against the local database :

```bash
yarn workspace @software-final/api db:verify
```

## Report Output

The report preview uses the browser print dialog . Choose a physical printer
for printing or choose the browser's "Save as PDF" destination to export a
PDF . The project does not keep an independent PDF file or report history .

## Troubleshooting

- If the API port is occupied , change `PORT` in `.env` and set `VITE_API_URL`
  to the same API address before starting the web app .
- If PostgreSQL connection fails , check that PostgreSQL is running , the
  database in `DATABASE_URL` exists , and the local user can connect to it .
- If migration fails , run it again after correcting `DATABASE_URL` . Do not
  delete the migration table or existing data as a first response .
- If the browser shows `API 未连接` , confirm the API health URL and
  `VITE_API_URL` use the same host and port , then refresh the page .
