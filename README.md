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
