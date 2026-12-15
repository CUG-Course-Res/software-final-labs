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
- `DATABASE_URL` : reserved for the PostgreSQL integration stage.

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

## Verify

Run the current workspace checks :

```bash
yarn typecheck
yarn test
yarn build
```

The API test checks `/health` . The web and domain test commands currently allow an empty test set because business behavior has not been implemented yet.
