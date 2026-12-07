# API documents

## Authentication routes

## Registration applications

Public applications are separate from sign-in and do not create active accounts. Each form uploads a separate profile picture and actual ID picture:

- `GET /api/applications/check-registered-accounts?type=student|admin&email=...` — include `studentId` and `studentLRN` for students or `username` for admins; checks registered accounts only and returns conflicting field names.
- `POST /api/applications/student` — multipart form with `completeName`, `email`, `password`, `confirmPassword`, `studentLRN`, `studentId`, `studentStrand`, `studentSection`, `profilePicture`, and `idPicture`.
- `POST /api/applications/admin` — multipart form with `completeName`, `username`, `email`, `password`, `confirmPassword`, `profilePicture`, and `idPicture`.

Both pictures must be JPEG, PNG, or WebP and no larger than 5 MB each. They are stored as distinct Azure Blob objects; the profile picture is assigned to the account after approval, while the actual ID remains associated with the application. Passwords are hashed before they are stored with an application. Public submission responses do not include password hashes or picture URLs.

The following routes require an authenticated, active administrator account:

- `GET /api/applications/:type?status=pending|approved|rejected|all&search=...`
- `GET /api/applications/:type/:id`
- `POST /api/applications/:type/:id/approve`
- `POST /api/applications/:type/:id/reject` with JSON `{ "reason": "..." }`
- `POST /api/applications/:type/:id/retry-email`
- `DELETE /api/applications/:type/:id` (rejected applications only; deletes both uploaded images)

Approval creates the account and updates the application in one database transaction. Rejection is recorded before its email notification is attempted. Notification delivery uses Resend when `RESEND_API_KEY` is configured (with `RESEND_FROM` set to a verified sender); otherwise it falls back to the existing SMTP transport configured by `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_API_KEY`, and `SMTP_FROM`. Failed notifications can be retried by an administrator.
