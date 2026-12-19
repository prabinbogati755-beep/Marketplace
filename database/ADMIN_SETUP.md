# Administrator setup

Use the Neon SQL Editor or your approved database administration connection
to promote an existing account to administrator. The account must already
exist in the `users` table.

By email:

```sql
UPDATE users
SET role = 'admin',
    status = 'active',
    updated_at = NOW()
WHERE email = 'replace-with-existing-user@example.com';
```

By username:

```sql
UPDATE users
SET role = 'admin',
    status = 'active',
    updated_at = NOW()
WHERE LOWER(username) = LOWER('replace-with-existing-username');
```

Verify the account:

```sql
SELECT id, name, username, email, role, status
FROM users
WHERE email = 'replace-with-existing-user@example.com';
```

## Safety

- Review the target row before updating it.
- Do not store passwords or secrets in this document.
- `server/scripts/seed-test-users.js` must never be run against production,
  `NODE_ENV=production`, or a hosted/non-local database.
- The seed script refuses production and non-local hosts, but it should still
  be used only for isolated local test databases.
- Rotating credentials and production promotion require separate authorized
  operational approval.
