# Cook API

Express API using Firebase (Firestore and Authentication). Needs Node 22.9 or newer.

```bash
npm install
cp .env.example .env   # then fill in the values
npm run dev            # http://localhost:3000/api/health
```

## Firebase key

In the Firebase console, open Project settings, then Service accounts, and generate a new private key.
Save it as `service-account.json` in this folder. It is ignored by git; never commit it.

Import `db` (Firestore) and `auth` from `src/config/firebase.js`.

## Layout

- `src/config/` – Firebase and other setup
- `src/routes/` – URL paths, mounted under `/api`
- `src/controllers/` – read the request, send the response
- `src/services/` – business logic and Firestore access
- `src/middlewares/` – error handling, auth checks
- `src/validators/` – input checks
- `src/utils/` – small shared helpers

## Products

All routes below need a Firebase ID token for a user with the custom claim `admin: true`
(`Authorization: Bearer <token>`). For local work without a login, set `AUTH_DISABLED=true` in `.env`.

| Method | Path | Does |
|---|---|---|
| GET, POST | `/api/categories` | List or add categories |
| PUT, DELETE | `/api/categories/:id` | Rename, change photo, or delete an empty category |
| PATCH | `/api/categories/:id/visibility` | Show or hide (`{ "visible": false }`) |
| PUT | `/api/categories/:id/products` | Move products here (`{ "productIds": [] }`) |
| GET, POST | `/api/users` | List admins, or create one (`{ "name", "email", "password" }`) |
| POST | `/api/users/:uid/approve` | Approve someone who asked for an account |
| POST | `/api/auth/register` | Public. Ask for an account (`{ name, email, password }`); an admin must approve it |
| DELETE | `/api/users/:uid` | Remove an admin (not yourself) |
| GET, POST | `/api/products` | List or add products |
| PATCH | `/api/products/stock` | Save a stock count (`{ "changes": [{ "productId", "w", "stock", "batch", "expiry" }] }`) |
| GET | `/api/orders` | All orders, newest first |
| GET, PUT, DELETE | `/api/products/:id` | Read, replace or delete one. The `id` is a code such as `CWS-0001` |
| PATCH | `/api/products/:id/visibility` | Show or hide on the website |
| POST | `/api/products/import` | Import a CSV (`text/csv`); add `?dryRun=true` to preview |
| POST | `/api/images` | Upload a JPG, PNG or WebP, up to 700 KB |
| GET | `/api/images/:id` | View a photo (no token needed) |

`npm test` runs the input checks.

CSV columns: `name, category, size, price, stock`, and optionally `mrp`. One row per pack size.
Imported products start hidden. Missing categories are created. Names that already exist are skipped.

Photos are stored in Firestore (`images` collection) because Firebase Storage needs the paid plan.
