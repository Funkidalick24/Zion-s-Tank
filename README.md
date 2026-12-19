# Chamber of Commerce Website with Denomination-Based Trust Ratings

This is a web application that connects people within the same denominations to build trust in commercial transactions.

## Project Structure
- `/src` - Source code
- `/src/models` - Database models
- `/src/database` - Database configuration and migrations
- `/src/controllers` - API controllers
- `/src/routes` - API routes
- `/src/middleware` - Middleware functions
- `/src/utils` - Utility functions
- `/views` - EJS templates
- `/views/partials` - Reusable template components (header, footer, etc.)
- `/public` - Static assets (CSS, JS, images)
- `/config` - Configuration files
- `/migrations` - Database migration scripts

## Technology Stack
- Node.js with Express.js
- EJS templating engine
- PostgreSQL database (NeonDB for development)
- Sequelize ORM

## Database Setup
This project uses NeonDB (serverless PostgreSQL) for the database.

1. Create a NeonDB account at https://neon.tech
2. Create a new project and get your connection string
3. Set the `DATABASE_URL` environment variable in your `.env` file:
   ```
   DATABASE_URL=postgresql://username:password@hostname/database?sslmode=require
   ```
4. Run migrations: `npm run migrate`

## Security and database operations

- Configure a strong, unique `JWT_SECRET` in every deployment environment. Production startup fails if it is missing.
- Set `DATABASE_URL` to the PostgreSQL connection string. TLS certificate verification is enabled by default; only set `DB_SSL_REJECT_UNAUTHORIZED=false` for a deliberately managed nonstandard certificate environment.
- Set `CORS_ORIGINS` to a comma-separated list of exact trusted frontend origins when the API is called cross-origin. Same-origin requests are allowed by default.
- Run `npm run migrate` before deploying schema changes. The migration runner records applied migrations in `SequelizeMeta` and baselines existing schemas created by the former `sequelize.sync()` startup flow.
- Product images accept PNG, JPEG and WebP, up to 5 MB each. By default they are written to `public/uploads/products`; configure `PRODUCT_UPLOAD_DIR` to a persistent volume on hosts with ephemeral filesystems. For serverless hosting, replace local disk storage with a durable object-storage provider before production use.
- Never commit `.env`, database files, runtime logs, dependency directories or uploaded images. The legacy SQLite artifact currently in the base branch is being handled separately; do not use it as an application database.

## Tests

Run the automated checks with:

```bash
npm ci
npm test -- --runInBand
```

The GitHub Actions workflow runs this test command on pushes to the main and feature branches and on pull requests to main.
