import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../generated/prisma/client.js";
import { env } from "../config/env.js";

let prismaClient: PrismaClient | undefined;

export function getPrismaClient(): PrismaClient {
  if (!env.DATABASE_URL) throw new Error("DATABASE_URL is not configured.");
  if (!prismaClient) {
    const adapter = new PrismaPg({ connectionString: env.DATABASE_URL });
    prismaClient = new PrismaClient({ adapter });
  }
  return prismaClient;
}

export async function checkDatabaseConnection(): Promise<void> {
  await getPrismaClient().$queryRaw`SELECT 1`;
}

export async function disconnectDatabase(): Promise<void> {
  if (prismaClient) {
    await prismaClient.$disconnect();
    prismaClient = undefined;
  }
}
