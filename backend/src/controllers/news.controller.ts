import { asyncHandler } from "../utils/async-handler.js";
import { newsQuerySchema } from "../validators/news.schema.js";
import { getLatestNews } from "../services/news/news.service.js";
export const getNews = asyncHandler(async (req, res) => {
  const query = newsQuerySchema.parse(req.query);
  const data = await getLatestNews(query.topic ?? "India", query.limit);
  res.status(200).json({ data, meta: { requestId: req.requestId } });
});
