import { getPrismaClient } from "../../database/prisma.js";
import { AppError } from "../../utils/app-error.js";

export async function listWatchlist(userId: string) {
  return getPrismaClient().stockWatchlist.findMany({
    where: { userId },
    orderBy: { createdAt: "desc" },
    take: 100
  });
}
export async function addWatchlistItem(userId: string, input: { symbol: string; exchange: "NSE" | "BSE" }) {
  try {
    return await getPrismaClient().stockWatchlist.create({
      data: { userId, symbol: input.symbol, exchange: input.exchange }
    });
  } catch (error) {
    if (typeof error === "object" && error !== null && "code" in error && error.code === "P2002") {
      throw new AppError(409, "WATCHLIST_ITEM_EXISTS", "This stock is already in your watchlist.");
    }
    throw error;
  }
}
export async function removeWatchlistItem(userId: string, id: string): Promise<void> {
  const result = await getPrismaClient().stockWatchlist.deleteMany({ where: { id, userId } });
  if (result.count !== 1) throw new AppError(404, "WATCHLIST_ITEM_NOT_FOUND", "The watchlist item was not found.");
}
