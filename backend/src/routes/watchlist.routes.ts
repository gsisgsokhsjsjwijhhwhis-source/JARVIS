import { Router } from "express";
import { authenticate } from "../middleware/authenticate.js";
import { csrfProtection } from "../middleware/csrf.js";
import { listWatchlist, addWatchlistItem, removeWatchlistItem } from "../controllers/watchlist.controller.js";

export const watchlistRouter = Router();
watchlistRouter.use(authenticate);
watchlistRouter.get("/", listWatchlist);
watchlistRouter.post("/", csrfProtection, addWatchlistItem);
watchlistRouter.delete("/:id", csrfProtection, removeWatchlistItem);
