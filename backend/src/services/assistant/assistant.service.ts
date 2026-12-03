import { getPrismaClient } from "../../database/prisma.js";
import { AppError } from "../../utils/app-error.js";
import { createMemory } from "../memory/memory.service.js";
import { createReminder } from "../reminders/reminders.service.js";
import { getWeather } from "../weather/weather.service.js";
import { getLatestNews } from "../news/news.service.js";
import { getStockQuote } from "../markets/markets.service.js";
import { answerWithAi } from "../ai/ai.service.js";
import { parseReminderText } from "./reminder-parser.js";
import { extractWeatherLocation } from "./weather-location-parser.js";
import { extractStockSymbol, getNewsTopics, isMarketHoursIntent, isNewsIntent, isStockIntent } from "./query-intent.js";

export interface AssistantReply {
  answer: string;
  sources: Array<{ label: string; url?: string; retrievedAt?: string }>;
}
type AssistantHistory = Array<{ role: "user" | "assistant"; content: string }>;

function escapeText(value: string): string {
  return value.replace(/[<>]/g, "");
}

async function answerReminderList(userId: string, dayOffset: number, language: "en" | "hi" | "kn"): Promise<AssistantReply> {
  const user = await getPrismaClient().user.findUnique({
    where: { id: userId },
    select: { timezone: true }
  });
  const timeZone = user?.timezone ?? "Asia/Kolkata";
  const { listRemindersForLocalDay } = await import("../reminders/reminders.service.js");
  const { getDateInTimeZone, addDaysToDateOnly, formatDateOnly, formatInstant } = await import("../../utils/date-time.js");
  const today = getDateInTimeZone(new Date(), timeZone);
  const targetDate = addDaysToDateOnly(today, dayOffset);
  const reminders = await listRemindersForLocalDay(userId, dayOffset, timeZone);

  if (!reminders.length) {
    return {
      answer: language === "hi"
        ? formatDateOnly(targetDate, timeZone) + " के लिए आपका कोई लंबित रिमाइंडर नहीं है।"
        : language === "kn"
          ? formatDateOnly(targetDate, timeZone) + " ಗಾಗಿ ಯಾವುದೇ ಬಾಕಿ ಇರುವ ಜ್ಞಾಪನೆಗಳಿಲ್ಲ."
          : "You have no pending reminders for " + formatDateOnly(targetDate, timeZone) + ".",
      sources: []
    };
  }

  const lines = reminders.map((item, index) => {
    const when = item.dueAt ? formatInstant(item.dueAt, timeZone) : "all day";
    return (index + 1) + ". " + escapeText(item.title) + " — " + when;
  });

  return {
    answer: language === "hi"
      ? formatDateOnly(targetDate, timeZone) + " के रिमाइंडर:\n" + lines.join("\n")
      : language === "kn"
        ? formatDateOnly(targetDate, timeZone) + " ರ ಜ್ಞಾಪನೆಗಳು:\n" + lines.join("\n")
        : "Your reminders for " + formatDateOnly(targetDate, timeZone) + ":\n" + lines.join("\n"),
    sources: []
  };
}

async function answerMemoryList(userId: string, language: "en" | "hi" | "kn"): Promise<AssistantReply> {
  const memories = await getPrismaClient().memory.findMany({
    where: { userId },
    orderBy: { updatedAt: "desc" },
    take: 10,
    select: { category: true, content: true, updatedAt: true }
  });
  if (!memories.length) {
    return {
      answer: language === "hi"
        ? "आपने अभी तक कोई निजी याद सेव नहीं की है।"
        : language === "kn"
          ? "ನೀವು ಇನ್ನೂ ಯಾವುದೇ ವೈಯಕ್ತಿಕ ನೆನಪುಗಳನ್ನು ಉಳಿಸಿಲ್ಲ."
          : "You haven't saved any personal memories yet.",
      sources: []
    };
  }
  return {
    answer: (language === "hi"
      ? "आपकी हाल की सेव की गई यादें:\n"
      : language === "kn"
        ? "ನಿಮ್ಮ ಇತ್ತೀಚಿನ ಉಳಿಸಿದ ನೆನಪುಗಳು:\n"
        : "Here are your recently saved memories:\n") +
      memories.map((item, index) => (index + 1) + ". [" + item.category.toLowerCase() + "] " + escapeText(item.content)).join("\n"),
    sources: []
  };
}

function normalizeHindiReminderInput(message: string): string {
  return message
    .replace(/^\s*(?:कृपया\s+)?मुझे\s+याद\s+दिलाओ(?:\s+कि)?/u, "remind me to ")
    .replace(/^\s*(?:कृपया\s+)?रिमाइंडर\s+(?:बनाओ|सेट\s+करो)\s*/u, "remind me to ")
    .replace(/कल\s+सुबह\s*(\d{1,2})\s*बजे/u, "tomorrow at $1 AM")
    .replace(/कल\s+दोपहर\s*(\d{1,2})\s*बजे/u, "tomorrow at $1 PM")
    .replace(/कल\s+(?:शाम|रात)\s*(\d{1,2})\s*बजे/u, "tomorrow at $1 PM")
    .replace(/परसों/u, "day after tomorrow")
    .replace(/कल/u, "tomorrow")
    .replace(/आज/u, "today");
}

export async function processAssistantMessage(
  userId: string,
  message: string,
  history: AssistantHistory = [],
  language: "en" | "hi" | "kn" = "en"
): Promise<AssistantReply> {
  const input = message.trim();
  if (!input || input.length > 4000) {
    throw new AppError(400, "ASSISTANT_MESSAGE_INVALID", "Enter a message between 1 and 4,000 characters.");
  }

  if (/^(?:hi|hello|hey|नमस्ते|नमस्कार|हाय|हैलो|ನಮಸ್ಕಾರ|ಹಲೋ|ಹಾಯ್)(?:\s+(?:jarvis|जार्विस|ಜಾರ್ವಿಸ್))?[.!?।]*$/iu.test(input)) {
    return {
      answer: language === "hi"
        ? "नमस्ते सर। बताइए, मैं आपकी क्या मदद कर सकता हूँ?"
        : language === "kn"
          ? "ನಮಸ್ಕಾರ ಸರ್. ನಾನು ನಿಮಗೆ ಹೇಗೆ ಸಹಾಯ ಮಾಡಲಿ?"
          : "Hello, sir. How can I help you?",
      sources: []
    };
  }
  if (/^(?:what is your name|who are you|तुम्हारा नाम क्या है|आप कौन हैं|तुम कौन हो|ನಿಮ್ಮ ಹೆಸರೇನು|ನೀವು ಯಾರು)\??$/iu.test(input)) {
    return {
      answer: language === "hi"
        ? "मैं JARVIS हूँ, आपका निजी AI सहायक। बताइए, मैं आपकी क्या मदद कर सकता हूँ?"
        : language === "kn"
          ? "ನಾನು JARVIS, ನಿಮ್ಮ ವೈಯಕ್ತಿಕ AI ಸಹಾಯಕ. ನಾನು ನಿಮಗೆ ಹೇಗೆ ಸಹಾಯ ಮಾಡಲಿ?"
          : "I'm JARVIS, your personal AI assistant. What can I help you with?",
      sources: []
    };
  }

  if (/^\s*(?:please\s+)?(?:remind\s+me\b|(?:set|create|add|schedule)\s+(?:a\s+)?reminder\b)|^\s*(?:कृपया\s+)?(?:मुझे\s+याद\s+दिलाओ|याद\s+दिलाना|रिमाइंडर\s+(?:बनाओ|सेट\s+करो))/u.test(input)) {
    const user = await getPrismaClient().user.findUnique({
      where: { id: userId },
      select: { timezone: true }
    });
    const timeZone = user?.timezone ?? "Asia/Kolkata";
    const parsed = parseReminderText(language === "hi" ? normalizeHindiReminderInput(input) : input, timeZone);

    if (!parsed) {
      return {
        answer: language === "hi"
          ? "मुझे रिमाइंडर की तारीख स्पष्ट नहीं हुई। उदाहरण: मुझे कल सुबह 9 बजे प्रोजेक्ट जमा करने की याद दिलाना।"
          : "I couldn't identify a clear future date. Try: Remind me to submit the project tomorrow at 9 AM. If no time is supplied, I will save a date-only reminder.",
        sources: []
      };
    }

    const reminder = await createReminder(userId, {
      title: parsed.title,
      timeZone,
      ...(parsed.dueAt ? { dueAt: parsed.dueAt } : {}),
      ...(parsed.dueDate ? { dueDate: parsed.dueDate } : {})
    });

    return {
      answer: language === "hi"
        ? "आपका रिमाइंडर सेव हो गया: " + escapeText(reminder.title) + " (" + (parsed.dueAt ?? parsed.dueDate ?? "") + ")।"
        : "Saved your reminder: " + escapeText(reminder.title) + " (" + (parsed.dueAt ?? parsed.dueDate ?? "") + ").",
      sources: []
    };
  }

  if ((/\b(what do i have|my schedule|my plans|my reminders|my appointments|what is planned|what's planned)\b/i.test(input) || /मेरे रिमाइंडर|मेरी योजनाएं|आज के काम|कल के काम|आज क्या|कल क्या/u.test(input)) &&
      (/\b(today|tomorrow)\b/i.test(input) || /आज|कल/u.test(input))) {
    return answerReminderList(userId, /\btomorrow\b|कल/u.test(input) ? 1 : 0, language);
  }

  if (/\b(what do you remember|what have you remembered|show my memories|my saved memories)\b|मेरी यादें|मेरी मेमोरी|क्या याद है|सहेजी हुई यादें/u.test(input)) {
    return answerMemoryList(userId, language);
  }

  if ((/^\s*(?:please\s+)?remember\s+(?:that\s+)?/i.test(input) || /^\s*(?:कृपया\s+)?(?:मुझे\s+)?(?:याद\s+रखो|याद\s+रखना)/u.test(input)) &&
      !/^\s*what\s+do\s+you\s+remember/i.test(input)) {
    const content = input
      .replace(/^\s*(?:please\s+)?remember\s+(?:that\s+)?/i, "")
      .replace(/^\s*(?:कृपया\s+)?(?:मुझे\s+)?(?:याद\s+रखो|याद\s+रखना)\s*/u, "")
      .trim();
    if (!content) return { answer: language === "hi" ? "मुझे क्या याद रखना चाहिए?" : "What should I remember?", sources: [] };

    if (/password|passcode|one[- ]time\s*code\b|\botp\b|secret|private key|bank account|card number|cvv/i.test(content)) {
      return {
        answer: "I won't store passwords, one-time codes, financial credentials or secret keys in personal memory.",
        sources: []
      };
    }

    const category = /\b(prefer|preference|likes?|dislikes?)\b/i.test(content) ? "PREFERENCE" : "PERSONAL";
    const memory = await createMemory(userId, { category, content });
    return {
      answer: language === "hi"
        ? "JARVIS मेमोरी में सेव किया: " + escapeText(memory.content)
        : "Saved to your JARVIS memory: " + escapeText(memory.content),
      sources: []
    };
  }

  if (/\b(weather|forecast|rain|temperature|wind|humidity)\b|मौसम|बारिश|तापमान|हवा|नमी/u.test(input)) {
    let location = extractWeatherLocation(input);

    if (!location) {
      const settings = await getPrismaClient().settings.findUnique({
        where: { userId },
        select: { preferredLocation: true }
      });
      location = settings?.preferredLocation ?? "Bengaluru, India";
    }

    if (!location) {
      return { answer: language === "hi" ? "मैं किस शहर का मौसम देखूँ? आप JARVIS Settings में अपना शहर सेव कर सकते हैं।" : "Which city should I check? You can also save your preferred city in JARVIS Settings.", sources: [] };
    }

    const wantsTomorrow = /\btomorrow\b|कल/u.test(input);
    const data = await getWeather(location, 2);
    const today = data.daily[0];
    const tomorrow = data.daily[1];
    const locationName = [data.location.name, data.location.country].filter(Boolean).join(", ");
    const lines = language === "hi" ? [
      locationName + " का मौसम:",
      "अभी: " + data.current.condition + ", तापमान " + data.current.temperatureC + "°C; महसूस " + data.current.feelsLikeC + "°C हो रहा है।",
      "नमी: " + data.current.humidityPercent + "%; हवा की गति: " + data.current.windSpeedKmh + " किमी/घंटा।",
      !wantsTomorrow && today ? "आज: " + today.minimumC + "–" + today.maximumC + "°C, " + today.condition +
        (today.precipitationProbabilityPercent === null ? "।" : ", बारिश की संभावना " + today.precipitationProbabilityPercent + "%।") : "",
      wantsTomorrow && tomorrow
        ? "कल: " + tomorrow.minimumC + "–" + tomorrow.maximumC + "°C, " + tomorrow.condition +
          (tomorrow.precipitationProbabilityPercent === null ? "।" : ", बारिश की संभावना " + tomorrow.precipitationProbabilityPercent + "%।")
        : "",
      "मौसम का पूर्वानुमान अनुमान है, गारंटी नहीं।"
    ] : language === "kn" ? [
      locationName + " ಹವಾಮಾನ:",
      "ಪ್ರಸ್ತುತ: " + data.current.condition + ", ತಾಪಮಾನ " + data.current.temperatureC + "°C; ಅನುಭವ " + data.current.feelsLikeC + "°C.",
      "ತೇವಾಂಶ: " + data.current.humidityPercent + "%; ಗಾಳಿಯ ವೇಗ: " + data.current.windSpeedKmh + " km/h.",
      !wantsTomorrow && today ? "ಇಂದು: " + today.minimumC + "–" + today.maximumC + "°C, " + today.condition +
        (today.precipitationProbabilityPercent === null ? "." : ", ಮಳೆಯ ಸಾಧ್ಯತೆ " + today.precipitationProbabilityPercent + "%.") : "",
      wantsTomorrow && tomorrow
        ? "ನಾಳೆ: " + tomorrow.minimumC + "–" + tomorrow.maximumC + "°C, " + tomorrow.condition +
          (tomorrow.precipitationProbabilityPercent === null ? "." : ", ಮಳೆಯ ಸಾಧ್ಯತೆ " + tomorrow.precipitationProbabilityPercent + "%.")
        : "",
      "ಹವಾಮಾನ ಮುನ್ಸೂಚನೆಯು ಅಂದಾಜು ಮಾತ್ರ, ಖಚಿತವಲ್ಲ."
    ] : [
      "Weather for " + locationName + ":",
      "Current: " + data.current.condition + ", " + data.current.temperatureC + "°C; feels like " + data.current.feelsLikeC + "°C.",
      "Humidity: " + data.current.humidityPercent + "%; wind: " + data.current.windSpeedKmh + " km/h.",
      !wantsTomorrow && today ? "Today: " + today.minimumC + "–" + today.maximumC + "°C, " + today.condition +
        (today.precipitationProbabilityPercent === null ? "." : ", rain probability " + today.precipitationProbabilityPercent + "%.") : "",
      wantsTomorrow && tomorrow
        ? "Tomorrow: " + tomorrow.minimumC + "–" + tomorrow.maximumC + "°C, " + tomorrow.condition +
          (tomorrow.precipitationProbabilityPercent === null ? "." : ", rain probability " + tomorrow.precipitationProbabilityPercent + "%.")
        : "",
      "Forecasts are estimates, not guarantees."
    ].filter(Boolean);

    return { answer: lines.join("\n"), sources: [{ label: data.source + " · " + data.attribution, retrievedAt: data.retrievedAt }] };
  }

  if (isMarketHoursIntent(input)) {
    return {
      answer: language === "hi"
        ? "NSE और BSE में सामान्य इक्विटी ट्रेडिंग सोमवार से शुक्रवार सुबह 9:15 बजे से दोपहर 3:30 बजे तक होती है। प्री-ओपन सत्र सामान्यतः सुबह 9:00 से 9:15 बजे तक होता है। एक्सचेंज की छुट्टियों और विशेष सत्रों में समय बदल सकता है।"
        : language === "kn"
          ? "NSE ಮತ್ತು BSE ಯಲ್ಲಿ ಸಾಮಾನ್ಯ ಇಕ್ವಿಟಿ ವಹಿವಾಟು ಸೋಮವಾರದಿಂದ ಶುಕ್ರವಾರದವರೆಗೆ ಬೆಳಿಗ್ಗೆ 9:15 ರಿಂದ ಮಧ್ಯಾಹ್ನ 3:30 ರವರೆಗೆ ನಡೆಯುತ್ತದೆ. ಪ್ರೀ-ಓಪನ್ ಅವಧಿ ಬೆಳಿಗ್ಗೆ 9:00 ರಿಂದ 9:15 ರವರೆಗೆ ಇರುತ್ತದೆ. ವಿನಿಮಯ ರಜಾದಿನಗಳಲ್ಲಿ ಸಮಯ ಬದಲಾಗಬಹುದು."
          : "Normal NSE and BSE equity trading is Monday to Friday from 9:15 AM to 3:30 PM India time. The pre-open session normally runs from 9:00 AM to 9:15 AM. Exchange holidays and special sessions can change the schedule.",
      sources: [
        { label: "NSE market timings", url: "https://www.nseindia.com/static/market-data/market-timings" },
        { label: "NSE pre-open session", url: "https://www.nseindia.com/static/products-services/equity-market-pre-open" }
      ]
    };
  }

  if (isNewsIntent(input)) {
    const topics = getNewsTopics(input);
    const settled = await Promise.allSettled(topics.map((topic) => getLatestNews(topic, 5)));
    const seenUrls = new Set<string>();
    const sections: string[] = [];
    const sources: AssistantReply["sources"] = [];

    for (let index = 0; index < settled.length; index += 1) {
      const result = settled[index];
      const topic = topics[index] ?? "Latest";
      if (result?.status !== "fulfilled") continue;
      const articles = result.value.articles.filter((article) => {
        if (seenUrls.has(article.url)) return false;
        seenUrls.add(article.url);
        return true;
      }).slice(0, 3);
      if (!articles.length) continue;

      sections.push(topic + ":\n" + articles.map((article, articleIndex) => {
        const date = article.publishedAt
          ? new Date(article.publishedAt).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", day: "2-digit", month: "short", year: "numeric" })
          : "date unavailable";
        sources.push({
          label: article.publisher + ": " + article.title,
          url: article.url,
          ...(article.publishedAt ? { retrievedAt: article.publishedAt } : {})
        });
        const summary = article.summary.trim().slice(0, 180);
        return (articleIndex + 1) + ". " + article.title + " — " + article.publisher + " (" + date + "). " + summary;
      }).join("\n"));
    }

    if (!sections.length) {
      return {
        answer: "I couldn't retrieve current headlines from the news feeds just now. Please retry shortly; I won't invent breaking news.",
        sources: []
      };
    }

    return {
      answer: (language === "hi"
        ? "यहाँ उपलब्ध ताज़ा सुर्खियाँ हैं। तारीखें भारतीय समय के अनुसार हैं।\n\n"
        : language === "kn"
          ? "ಲಭ್ಯವಿರುವ ಇತ್ತೀಚಿನ ಪ್ರಮುಖ ಸುದ್ದಿಗಳು ಇಲ್ಲಿವೆ. ದಿನಾಂಕಗಳು ಭಾರತೀಯ ಸಮಯದಲ್ಲಿವೆ.\n\n"
          : "Here are the latest available headlines. Publication dates are shown in India time.\n\n") + sections.join("\n\n"),
      sources: sources.slice(0, 15)
    };
  }

  if (isStockIntent(input)) {
    const detectedSymbol = extractStockSymbol(input);
    const generalMarketRequest = /\b(stock market|share market|market overview|overall market|market update|market summary|market information|stock information|market today|today'?s? stock market)\b|शेयर बाजार|आज का बाजार|बाजार की स्थिति/u.test(input);
    const symbol = detectedSymbol ?? (generalMarketRequest ? "NIFTY50" : null);
    if (!symbol) {
      return {
        answer: "Which company, index or ticker should I check? You can ask for Tata Gold, Tata Investment, NIFTY 50, SENSEX or a symbol such as RELIANCE.",
        sources: []
      };
    }
    const exchange = /\bBSE\b/i.test(input) ? "BSE" : "NSE";
    const quote = await getStockQuote(symbol, exchange);
    const priceLabel = quote.priceStatus === "delayed" ? "latest available delayed quote" : "last available closing quote";
    const changeText = quote.changePercent === null
      ? "Change versus previous close is unavailable."
      : "Change versus previous close: " + (quote.changePercent >= 0 ? "+" : "") + quote.changePercent.toFixed(2) + "%.";
    const quoteTimeText = quote.quoteTime
      ? "Last quote time: " + new Date(quote.quoteTime).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" }) + " IST."
      : "Intraday quote time is unavailable; this is daily close data.";
    const answer = [
      quote.displayName + " (" + quote.symbol + ", " + quote.exchange + ")",
      (quote.currency === "INR" ? "Price: ₹" : "Index level: ") + quote.price.toLocaleString("en-IN", { maximumFractionDigits: 2 }) + (quote.currency === "POINTS" ? " points" : "") + " — " + priceLabel + ".",
      "Open: " + (quote.currency === "INR" ? "₹" : "") + quote.open.toLocaleString("en-IN", { maximumFractionDigits: 2 }) +
        "; day high: " + (quote.currency === "INR" ? "₹" : "") + quote.high.toLocaleString("en-IN", { maximumFractionDigits: 2 }) +
        "; day low: " + (quote.currency === "INR" ? "₹" : "") + quote.low.toLocaleString("en-IN", { maximumFractionDigits: 2 }) + (quote.currency === "POINTS" ? " points" : "") + ".",
      quote.previousClose === null ? "" : "Previous close: " + (quote.currency === "INR" ? "₹" : "") + quote.previousClose.toLocaleString("en-IN", { maximumFractionDigits: 2 }) + (quote.currency === "POINTS" ? " points" : "") + ".",
      changeText,
      "Trading date: " + quote.lastTradingDate + ". " + quoteTimeText,
      "Normal NSE/BSE equity hours: 9:15 AM to 3:30 PM IST on exchange working days.",
      quote.notice
    ].filter(Boolean);
    return {
      answer: answer.join("\n"),
      sources: [
        { label: quote.source + " quote", url: quote.sourceUrl, ...(quote.quoteTime ? { retrievedAt: quote.quoteTime } : { retrievedAt: quote.retrievedAt }) },
        { label: "Official NSE trading timings", url: "https://www.nseindia.com/static/market-data/market-timings" }
      ]
    };
  }

  const answer = await answerWithAi(input, history, language);
  return { answer, sources: [] };
}
