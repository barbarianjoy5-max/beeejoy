# InsForge Data Export — Migration Manifest

**Source:** InsForge project `beeejoy` (id `24d8903d-beb9-4025-abad-06cc0f5644bf`, appkey `js5krty8`, region `ap-southeast`)
**Database export timestamp:** `2026-12-25T20:40:38.671Z` (UTC)
**Target:** Supabase (PostgreSQL 17.12), branch `supabase-migration`
**Scope of this package:** inventory and integrity evidence only. No row values and no file bytes are committed — see [What is deliberately not here](#what-is-deliberately-not-here).

---

## 1. Database export

`public` schema only. InsForge-managed schemas were not exported; `auth.users` and
`storage.s3_access_keys` were never read (see §4).

| Metric | Value |
| --- | --- |
| Tables in `public` | 20 |
| Populated tables | 12 |
| Empty tables | 8 |
| Total rows | **661** |
| Foreign key edges | 28 |
| — of which point at `auth.users` | 10 (across 9 tables) |
| — public-schema-only edges | 18 |
| Generated columns | 2 (both `STORED`) |
| Identity columns | 0 |

### Row counts (exact)

Counts are exact `COUNT(*)` results taken from the full row export, **not**
`pg_class.reltuples` estimates. The earlier audit file `../audit/22-row-counts.json`
holds catalog estimates and differs (see the drift note below).

| Table | Exact rows | Catalog estimate | Drift |
| --- | ---: | ---: | ---: |
| `analytics_page_views` | 379 | 378 | +1 |
| `analytics_visitors` | 211 | 211 | 0 |
| `products` | 11 | 11 | 0 |
| `profiles` | 11 | 11 | 0 |
| `analytics_download_clicks` | 11 | 11 | 0 |
| `storage_egress_logs` | 10 | 10 | 0 |
| `categories` | 8 | 8 | 0 |
| `site_settings` | 7 | 7 | 0 |
| `membership_payments` | 6 | 6 | 0 |
| `vendors` | 5 | 5 | 0 |
| `free_download_controls` | 1 | 1 | 0 |
| `software_releases` | 1 | 1 | 0 |
| `license_activations` | 0 | 0 | 0 |
| `licenses` | 0 | 0 | 0 |
| `manual_payment_submissions` | 0 | 0 | 0 |
| `order_items` | 0 | 0 | 0 |
| `orders` | 0 | 0 | 0 |
| `product_download_sources` | 0 | 0 | 0 |
| `seller_withdrawals` | 0 | 0 | 0 |
| `storage_quota_alerts` | 0 | 0 | 0 |

`analytics_page_views` was under-counted by the catalog estimate, which is the
practical reason exact counts are used here.

### Relationships and insert order

`database/foreign-keys.json` carries every FK with its `onDelete` / `onUpdate`
action and column mapping. `database/import-order.json` is a topological order
computed from the public-schema edges only:

```
analytics_page_views, analytics_visitors, categories, free_download_controls,
orders, profiles, site_settings, storage_quota_alerts, vendors,
manual_payment_submissions, membership_payments, products, seller_withdrawals,
licenses, product_download_sources, software_releases, analytics_download_clicks,
license_activations, order_items, storage_egress_logs
```

**Relational-integrity prerequisite.** Nine tables carry ten foreign keys to `auth.users`
(`profiles.id`, `vendors.user_id`, `membership_payments.user_id`,
`membership_payments.reviewed_by`, `licenses.customer_id`, `orders.customer_id`,
`manual_payment_submissions.reviewed_by`, `free_download_controls.paused_by`,
`seller_withdrawals.processed_by`, `storage_egress_logs.downloaded_by`). Those
referenced rows live in the InsForge-managed `auth` schema and are **not** part of
this export, so the corresponding Supabase `auth.users` rows must be created first
by the auth migration path — they cannot be exported as ordinary data. This is the
same blocker recorded as U-1 / U-1b in
[`../migrations/UNRESOLVED-ITEMS.md`](../migrations/UNRESOLVED-ITEMS.md).

### Generated columns

Both are `GENERATED ALWAYS AS ... STORED` and **must be omitted from any INSERT
column list**; PostgreSQL computes them:

| Table | Column | Expression |
| --- | --- | --- |
| `analytics_download_clicks` | `click_date` | `analytics_dhaka_day(occurred_at)` |
| `analytics_page_views` | `view_date` | `analytics_dhaka_day(occurred_at)` |

There are no identity columns, so no sequence `setval()` resynchronisation is
needed after import. Primary keys are `uuid` values produced by
`gen_random_uuid()`; preserve the exported ids verbatim because foreign keys
reference them.

---

## 2. Storage export

| Metric | Value |
| --- | --- |
| Buckets | 2 |
| Objects | **82** |
| Total bytes | **41,219,178** (39.31 MiB) |
| Objects downloaded and byte-verified | **82 / 82** |
| Download failures | 0 |
| SHA-256 digests recorded | 82 |

| Bucket | Public on InsForge | Objects | Bytes | Committed here |
| --- | --- | ---: | ---: | --- |
| `public-assets` | yes | 77 | 34,497,368 | keys + metadata only |
| `software-packages` | **no** | 5 | 6,721,810 | keys + metadata only |

`storage/objects.json` holds, for every object: original **bucket name**, original
**file path (key)**, size, MIME type, upload timestamp, ETag and SHA-256.
`storage/SHA256SUMS.txt` is the same data in the conventional `<sha256>  bucket/key`
form so it can be checked with `sha256sum -c` after the files are re-uploaded.

Three objects have a null MIME type in the InsForge catalog. That catalog defect is
also what makes `insforge storage list-objects` fail outright on these buckets
(see §5); the inventory here was produced by reading `storage.objects` directly.

`uploaded_by` and `s3_access_key_id` were deliberately left out of the published
inventory: the first is a personal user identifier, the second ties objects to API
credentials. Neither is needed to relocate a file.

---

## 3. Export locations

| Artifact | Location | Contents |
| --- | --- | --- |
| `MANIFEST.md` | this file | human-readable summary |
| `MANIFEST.json` | `supabase/export/MANIFEST.json` | machine-readable manifest |
| Table structure | `supabase/export/database/tables-structure.json` | 20 tables: columns, types, nullability, defaults, index/FK/policy/trigger counts, exact row counts |
| Row counts | `supabase/export/database/row-counts.json` | exact counts vs catalog estimates |
| Foreign keys | `supabase/export/database/foreign-keys.json` | 28 edges with referential actions |
| Generated columns | `supabase/export/database/generated-columns.json` | 2 stored generated columns + import rules |
| Insert order | `supabase/export/database/import-order.json` | topological order |
| Sensitivity map | `supabase/export/database/sensitive-data-classification.json` | what was withheld and why |
| Storage objects | `supabase/export/storage/objects.json` | 82 objects: bucket, key, size, MIME, uploaded_at, etag, sha256 |
| Buckets | `supabase/export/storage/buckets.json` | 2 buckets with public flag |
| Checksums | `supabase/export/storage/SHA256SUMS.txt` | 82 SHA-256 digests |
| Download report | `supabase/export/storage/download-verification.json` | 82 verified / 0 failed |

### Local-only artifacts (not committed, git-ignored)

Held under `.audit-scratch/` in this working tree, which `.gitignore` excludes at
line 45 (rule added by commit `9e30e33` on this very branch):

| Path | Contents |
| --- | --- |
| `.audit-scratch/full-export.json` | all 661 row values for all 20 tables |
| `.audit-scratch/storage-objects/<bucket>/<key>` | the 82 files, 41,219,178 bytes, directory layout mirroring bucket + original key |

These are the authoritative copies for the actual data move. The published digests in
§2 let anyone confirm that a local copy still matches what was exported.

---

## 4. What is deliberately not here

The target branch is on a **public** GitHub repository and git history cannot be
cleaned without a rewrite, so the following stay local:

- **Row values.** `profiles` (11/11 rows carry `email` and `full_name`), `vendors`
  (5/5 carry `payout_info`), `membership_payments` (6/6 carry `reference` and
  `checkout_url`), plus 601 visitor/device tracking rows across `analytics_*` and
  `storage_egress_logs`.
- **File bytes**, including the 5 objects in the **private** `software-packages`
  bucket.
- **Anything from `auth.users`** — password hashes, identity-provider links, reset
  tokens. Never queried, never exported. User migration must run through Supabase
  Auth's own import path.
- **Anything from `storage.s3_access_keys`** — that table holds
  `secret_access_key_encrypted`. Never queried, never exported.
- **Any `.env` file, API key, anon/service-role key or token.** Verified absent: a
  pattern sweep of every committed byte of this package found 0 matches for bcrypt
  hashes, JWTs, GitHub tokens, AWS access key ids, Stripe live/test keys, webhook
  secrets, PEM private-key blocks and credentials embedded in connection URLs, and 0 files
  whose name looks like an env/secret/token file.

  Independently of the pattern sweep, every string value of 12 characters or more from all
  661 exported rows was searched for inside this package: no personal, financial or
  tracking value occurs in it. The only substring coincidences are product slugs and user
  UUIDs that already form part of public storage keys.

One disclosure that **is** unavoidable given the request for original file paths: 33
of the 82 keys are `avatars/<uuid>-<timestamp>.<ext>` inside the public `public-assets`
bucket, so they contain a user UUID. Those URLs are already served publicly by the
storefront today, so the key list reveals no new personal data, but if the Supabase
target should not encode user ids in object paths, re-key them during upload.

---

## 5. Known platform defect hit during export

`insforge storage list-objects <bucket>` fails for **both** buckets with a client-side
schema validation error (`Expected string, received null` at `data[N].mimeType`) because
three objects have a null MIME type. The command cannot list them at all. Working
around it by querying `storage.objects` directly produced the verified inventory above;
`storage download` is unaffected and retrieved all 82 objects.

---

## 6. How to use this package for the data move

1. Create the Supabase schema from `../migrations/` (apply order in
   [`../migrations/README.md`](../migrations/README.md)); deferred steps stay in
   `../deferred/` on purpose.
2. Import users through Supabase Auth first — the ten FKs to `auth.users` (nine
   tables) cannot be satisfied otherwise.
3. Load rows from `.audit-scratch/full-export.json` following
   `database/import-order.json`, omitting the two generated columns listed in §1.
4. Re-upload `.audit-scratch/storage-objects/` into the two Supabase buckets keeping
   the original keys, then verify with `sha256sum -c storage/SHA256SUMS.txt`.
5. Recreate `public-assets` as public and `software-packages` as **private**.

Nothing in this package has been applied to any database, and nothing was deployed.
