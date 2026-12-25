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
| PATCH | `/api/orders/:id` | Change the status, the amount paid, or both. New or Packed can move to Packed, Delivered, Cancelled or Refunded; Delivered or Cancelled can only be Refunded. Cancelling or refunding before delivery puts the stock back. The customer is emailed when the status changes. |
| GET, POST | `/api/coupons` | List or add coupons (`{ code, type: "percent"\|"flat"\|"ship", value, min, max, desc, active, firstOrderOnly }`) |
| PUT, DELETE | `/api/coupons/:code` | Edit or delete a coupon |
| PATCH | `/api/coupons/:code/active` | Switch a coupon on or off (`{ "active": false }`) |
| GET, POST | `/api/combos` | List or add combos (`{ name, desc, price, items: [productIds] }`) |
| PUT, DELETE | `/api/combos/:id` | Edit or delete a combo |
| GET | `/api/customers` | Customers with their order count and spend |
| GET | `/api/reviews` | All reviews, including hidden ones |
| PATCH, DELETE | `/api/reviews/:id/hidden`, `/api/reviews/:id` | Hide or show a review (`{ "hidden": true }`), or delete it. The product's star rating follows. |
| GET | `/api/messages` | Contact-form messages |
| PATCH, DELETE | `/api/messages/:id/read`, `/api/messages/:id` | Mark read or new (`{ "read": true }`), or delete |
| GET, DELETE | `/api/subscribers`, `/api/subscribers/:id` | Newsletter list, remove one |
| GET, PUT, DELETE | `/api/products/:id` | Read, replace or delete one. The `id` is a code such as `CWS-0001` |
| PATCH | `/api/products/:id/visibility` | Show or hide on the website |
| POST | `/api/products/import` | Import a CSV (`text/csv`); add `?dryRun=true` to preview |
| POST | `/api/images` | Upload a JPG, PNG or WebP, up to 700 KB |
| GET | `/api/images/:id` | View a photo (no token needed) |

`npm test` runs the input checks.

CSV columns: `name, category, size, price, stock`, and optionally `mrp`. One row per pack size.
Imported products start hidden. Missing categories are created. Names that already exist are skipped.

Photos are stored in Firestore (`images` collection) because Firebase Storage needs the paid plan.

## Storefront (customer website)

Used by Cook-frontend. Customers sign in with a 6-digit code sent to their email; the API then
gives a signed session (`Authorization: Bearer <token>`, signed with `SESSION_SECRET`).

| Method | Path | Does |
|---|---|---|
| GET | `/api/shop/catalog` | Visible categories and products with today's prices, combos, active coupons, delivery rules |
| GET | `/api/shop/products/:id/reviews` | A product's reviews |
| POST | `/api/shop/auth/code` | Email a login code (`{ "email" }`). Wait 30 s between codes, 5 an hour |
| POST | `/api/shop/auth/verify` | Check the code (`{ "email", "code" }`), returns `{ token, customer }` |
| POST | `/api/shop/subscribe` | Join the newsletter (`{ email }`); sends a welcome email with WELCOME10 |
| POST | `/api/shop/contact` | Contact form (`{ name, contact, message }`); saved and emailed to `SHOP_EMAIL` |
| POST | `/api/shop/orders` | Place an order (`{ items: [{ id, w, q }], coupon, express, pay: "COD" \| "Online", phone, address }`) |
| POST | `/api/shop/checkouts/:id/pay` | Confirm an online payment with what Razorpay's checkout returned |
| POST | `/api/shop/checkouts/:id/cod` | After a failed payment, place the same cart as cash on delivery |
| POST | `/api/shop/razorpay/webhook` | Razorpay confirms payments here too, in case the customer closed the page |
| GET, PUT | `/api/me` | The customer's profile (`{ name, phone }`) |
| POST, DELETE | `/api/me/addresses(/:id)` | Saved addresses |
| PUT | `/api/me/wishlist` | `{ "ids": [] }` |
| GET | `/api/me/orders(/:id)` | The customer's orders |
| POST | `/api/me/reviews` | Review a product the customer has ordered (`{ productId, rating, text }`) |

The server bills every order itself: prices, offers, coupons, delivery and stock are checked again,
whatever the browser sent. Cash-on-delivery orders are saved at once. Online orders are saved only
after Razorpay confirms the payment, so the admin panel never shows unpaid orders. Saving an order
lowers the stock and takes the next order number in one transaction, then emails the customer and
`SHOP_EMAIL`.

Collections: `customers`, `loginCodes`, `checkouts`, `orders`, `coupons`, `combos`, `reviews`, `subscribers`, `messages`.

## Running on your own computer

```bash
npm start                # the API on port 3000, using the Firebase project in .env
```

Without SMTP settings, emails are saved in `mail-outbox/` (open them in a browser), and the login
code is also shown on the website. Without Razorpay keys, online payment uses a pretend payment screen.
