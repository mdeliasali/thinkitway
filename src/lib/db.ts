import { PrismaClient } from '@prisma/client'

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined
}

/* Query logging is opt-in (PRISMA_LOG_QUERIES=true). Leaving it on in
   production floods the logs with every SQL statement and slows the app down. */
const logQueries = process.env.PRISMA_LOG_QUERIES === 'true'

export const db =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: logQueries ? ['query', 'warn', 'error'] : ['error'],
  })

if (process.env.NODE_ENV !== 'production') globalForPrisma.prisma = db
