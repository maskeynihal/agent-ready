# Taskboard

Small team task tracker: projects, and tasks on a board (todo / doing / done).

- `apps/web`: React front end (Vite).
- `apps/api`: Express API in TypeScript.
- `packages/shared`: zod schemas and helpers shared by both.
- Data: DynamoDB, single table (`apps/api/src/db/table.ts`).

## Run locally

    docker run -d -p 8000:8000 amazon/dynamodb-local
    npm install
    DYNAMODB_ENDPOINT=http://localhost:8000 npm run create-table -w apps/api
    npm run dev:api
    npm run dev:web

## Test

    npm test
