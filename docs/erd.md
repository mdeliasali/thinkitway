# Database ERD and backup guide

The console stores everything in a single SQLite file (`data/whatsapp.db` by
default, configurable through `DATABASE_URL`). There is no separate database
server to install or operate.

`database/schema.sql` is the portable definition of this model and mirrors
`prisma/schema.prisma`. `database/seed.sql` loads the same demo content as
`npm run db:seed`.

## Entity relationship diagram

```mermaid
erDiagram
    BUSINESS_SETTINGS {
        string id PK "singleton: default"
        string businessName
        string businessAddress
        string businessInfo
        string botTone
        string timezone
        string connectionMethod
        string waPhoneNumberId
        string waWabaId
        string waAccessToken
        string waVerifyToken
        string connectionStatus
        string aiProvider
        string aiApiKey
        string aiModel
        string fallbackMessage
        string handoffKeywords
        string awayMode
        string awayMessage
        datetime updatedAt
    }

    WORKING_HOUR {
        string id PK
        int dayOfWeek UK "0=Sun .. 6=Sat"
        boolean isOpen
        string openTime
        string closeTime
    }

    FAQ {
        string id PK
        string question
        string answer
        string keywords
        boolean isActive
        datetime createdAt
        datetime updatedAt
    }

    CONVERSATION {
        string id PK
        string customerPhone
        string customerName
        string status "AI_ACTIVE | HUMAN_HANDOFF | RESOLVED"
        string source "WHATSAPP | SANDBOX"
        string lastMessagePreview
        datetime lastMessageAt
        int unreadCount
        datetime createdAt
    }

    MESSAGE {
        string id PK
        string conversationId FK
        string waMessageId
        string senderType "CUSTOMER | AI | AGENT | SYSTEM"
        string body
        string deliveryStatus
        datetime createdAt
    }

    CONVERSATION ||--o{ MESSAGE : "has"
```

`BusinessSettings`, `WorkingHour` and `Faq` stand alone. `Message` belongs to
one `Conversation`; deleting a conversation deletes its messages through the
`ON DELETE CASCADE` foreign key. `Message.conversationId` is indexed for the
chat view, and `Conversation` is indexed on `status`, `customerPhone` and
`lastMessageAt` for the inbox filters, contact lookup and sort order.

There is no users or agents table: the product has one admin, authenticated by
`ADMIN_PASSWORD` from the environment, and the session lives in a signed cookie.
Sandbox runs are ordinary `Conversation` rows with `source = 'SANDBOX'`, which
keeps simulated chats out of the live WhatsApp flow without a second schema.

## Where the file lives

| Environment | Default path | How it is set |
| --- | --- | --- |
| Local development | `./db/dev.db` | `DATABASE_URL` in `.env` |
| Docker Compose | `/app/data/whatsapp.db` | `DATABASE_URL` in `docker-compose.yml` |
| VPS / systemd | `/var/lib/whatsapp-support/whatsapp.db` | `DATABASE_URL` in the service unit |
| Render (demo) | `./data/whatsapp.db` | `DATABASE_URL` in `render.yaml` |

The folder is created automatically on first start. On hosts with an ephemeral
filesystem, mount a persistent disk at the database folder or point
`DATABASE_URL` at a persistent volume.

## Backups

SQLite is a single file, so a backup is one copy. Use the online backup command
so a running process cannot leave you with a half-written file:

```bash
sqlite3 data/whatsapp.db ".backup 'backup/whatsapp-2026-12-03.db'"
```

Cross-platform alternative with no SQLite CLI installed: stop the app, copy the
database file, then start it again.

```bash
# macOS / Linux
cp data/whatsapp.db backup/whatsapp-$(date +%F).db

# Windows PowerShell
Copy-Item data\whatsapp.db backup\whatsapp-$(Get-Date -Format yyyy-MM-dd).db
```

Restore by stopping the app, replacing `data/whatsapp.db` with the backup, and
starting the app again. Keep the `-wal` and `-shm` files out of a cold copy; a
clean shutdown checkpoints them into the main file.

## Schema changes

- During development: edit `prisma/schema.prisma` and run `npm run db:push`.
- For a new install: `npm run db:push && npm run db:seed`.
- For a plain SQLite client without Node: `sqlite3 data/whatsapp.db < database/schema.sql`.
- Keep `database/schema.sql` in sync with the Prisma model whenever a field is
  added or removed.

## Inspecting data

```bash
sqlite3 data/whatsapp.db "SELECT status, COUNT(*) FROM Conversation GROUP BY status;"
sqlite3 data/whatsapp.db "SELECT question, isActive FROM Faq ORDER BY createdAt;"
```

Both commands are read-only and safe to run while the app is live.
