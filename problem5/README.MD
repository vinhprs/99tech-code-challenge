# Brand Management API

A small CRUD service for brands, structured around a Hexagonal (Ports & Adapters)
layout: each module exposes a `service` interface, an HTTP controller adapter,
and a TypeORM repository adapter.

## Run locally

```bash
cp .env.example .env       # fill in real values
docker compose up -d
```

The postgres container initialises itself from `init-db/create-tables.sql`
(mounted into `/docker-entrypoint-initdb.d`). The API container waits for the
DB healthcheck before starting.

- API:      http://localhost:8000
- Health:   `GET /`

## Endpoints

All under `/v1`:

| Method | Path           | Body / Query                                     | Status        |
| ------ | -------------- | ------------------------------------------------ | ------------- |
| POST   | `/brands`      | `{ name, logo?, description? }`                  | 201 / 400 / 409 |
| GET    | `/brands`      | `?page=1&limit=10&name=foo&status=active`        | 200           |
| GET    | `/brands/:id`  | —                                                | 200 / 404     |
| PATCH  | `/brands/:id`  | `{ name?, logo?, description?, status? }`        | 200 / 400 / 404 / 409 |
| DELETE | `/brands/:id`  | —                                                | 204 / 404     |

### Error response shape

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Invalid request",
    "details": { "name": ["name must be at least 2 characters"] }
  }
}
```

| Status | Code                | When                                       |
| ------ | ------------------- | ------------------------------------------ |
| 400    | `VALIDATION_ERROR`  | Body / query / params failed validation    |
| 404    | `NOT_FOUND`         | Brand id does not exist (or soft-deleted)  |
| 409    | `CONFLICT`          | Brand name already exists                  |
| 429    | —                   | Rate limit (120 req/min/IP)                |
| 500    | `INTERNAL_ERROR`    | Unhandled error; details hidden in prod    |

## Notes

- `synchronize` is **off**. The SQL file is the source of truth; the TypeORM
  entity is kept aligned with it manually for now (migrations would be the
  next step).
- Soft-delete is implemented via `status = 'deleted'`; deleted rows are
  filtered out of `GET` responses but kept in the DB for audit.
- `name` filter uses `ILIKE '%...%'` backed by a `pg_trgm` GIN index.
