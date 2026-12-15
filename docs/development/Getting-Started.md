# Getting Started

## Prerequisites

- Node.js
- Corepack
- PostgreSQL 15 or a compatible local PostgreSQL installation
- Yarn 4.19.0 , activated through Corepack

The project does not use Docker.

## Install

From the project root :

```bash
corepack enable
yarn install
```

## Environment

Copy `.env.example` to `.env` and adjust the values for the local machine :

```bash
cp .env.example .env
```

The initialization stage reads these values :

- `PORT` : API port , default `3000` .
- `HOST` : API bind address , default `127.0.0.1` .
- `VITE_API_URL` : API URL used by the web development build.
- `DATABASE_URL` : PostgreSQL connection string used by the API and Drizzle commands.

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

The Vite development server prints its local URL when it starts.

Initialize the local database :

```bash
DATABASE_URL='postgresql://zelong@127.0.0.1:5432/software_final_dev' \
  yarn workspace @software-final/api db:migrate
yarn workspace @software-final/api db:seed
```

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
DATABASE_URL='postgresql://zelong@127.0.0.1:5432/software_final_dev' \
  yarn workspace @software-final/api db:verify
```
