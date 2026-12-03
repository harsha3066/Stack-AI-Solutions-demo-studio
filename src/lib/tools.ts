// Live-data tools the assistant can call (OpenAI-style function calling).
// Both sources are free and need no API key:
//   - Weather: Open-Meteo (https://open-meteo.com)
//   - News:    Google News RSS
// The model decides when to call them (e.g. "what's the weather in Pune?", "latest cricket news").

import { COMPANY_SECTIONS, COMPANY_TOPICS } from "./companyKnowledge";

export type ToolSpec = {
  type: "function";
  function: { name: string; description: string; parameters: Record<string, unknown> };
};

export const TOOL_SPECS: ToolSpec[] = [
  {
    type: "function",
    function: {
      name: "get_company_info",
      description:
        "Official information about Stack AI Solutions from its website and LinkedIn page: overview, contact and booking, services, entry points and typical results, delivery process and compliance, products (Stack Browser, TalentPool AI), clients and industries, case studies, research, careers and open roles, LinkedIn profile and recent LinkedIn posts (followers, company size, posts), privacy and terms. Use for ANY question about Stack AI Solutions, its team, offerings, clients, jobs or how to work with it.",
      parameters: {
        type: "object",
        properties: {
          topics: {
            type: "array",
            items: { type: "string", enum: [...COMPANY_TOPICS, "industries", "all"] },
            description: "One or more sections to fetch. Use 'all' when unsure or for broad questions.",
          },
        },
        required: ["topics"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "get_weather",
      description:
        "Get the current weather and a 3-day forecast for a city or place. Use for ANY question about weather, temperature, rain, heat or what to wear.",
      parameters: {
        type: "object",
        properties: {
          location: { type: "string", description: "City or place name, e.g. 'Hyderabad' or 'Mumbai, India'. Use 'Hyderabad' if the user gave none." },
        },
        required: ["location"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "get_news",
      description:
        "Get the latest news headlines. Use for ANY question about news, current events, today's headlines, sports scores, markets or recent happenings.",
      parameters: {
        type: "object",
        properties: {
          topic: { type: "string", description: "Optional topic or keywords, e.g. 'cricket', 'stock market', 'Hyderabad'. Omit for top headlines." },
          region: { type: "string", enum: ["india", "world"], description: "Edition to use. Default 'india'." },
        },
      },
    },
  },
];

// WMO weather codes -> words
const WMO: Record<number, string> = {
  0: "clear sky", 1: "mainly clear", 2: "partly cloudy", 3: "overcast", 45: "fog", 48: "freezing fog",
  51: "light drizzle", 53: "drizzle", 55: "heavy drizzle", 61: "light rain", 63: "rain", 65: "heavy rain",
  66: "freezing rain", 67: "heavy freezing rain", 71: "light snow", 73: "snow", 75: "heavy snow", 77: "snow grains",
  80: "light showers", 81: "showers", 82: "violent showers", 85: "snow showers", 86: "heavy snow showers",
  95: "thunderstorm", 96: "thunderstorm with hail", 99: "severe thunderstorm with hail",
};

async function getJson(url: string) {
  const res = await fetch(url, { signal: AbortSignal.timeout(10_000), headers: { "User-Agent": "stack-ai-demo/1.0" } });
  if (!res.ok) throw new Error(`${new URL(url).host} returned ${res.status}`);
  return res.json();
}

async function getWeather(args: { location?: string }) {
  const query = (args.location || "Hyderabad").trim().slice(0, 80);
  // Geocoding works best with just the place name, so try "Pune, India" and then "Pune".
  const tries = [query, query.split(",")[0].trim()];
  let place: { name: string; latitude: number; longitude: number; country?: string; admin1?: string } | undefined;
  for (const q of tries) {
    const geo = await getJson(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=1&language=en&format=json`);
    place = geo?.results?.[0];
    if (place) break;
  }
  if (!place) return { error: `Could not find a place called "${query}".` };

  const w = await getJson(
    `https://api.open-meteo.com/v1/forecast?latitude=${place.latitude}&longitude=${place.longitude}` +
      "&current=temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,wind_speed_10m,precipitation" +
      "&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max,weather_code&timezone=auto&forecast_days=3",
  );
  const c = w.current;
  return {
    place: [place.name, place.admin1, place.country].filter(Boolean).join(", "),
    observed_at_local_time: c.time,
    now: {
      condition: WMO[c.weather_code] ?? `code ${c.weather_code}`,
      temperature_c: c.temperature_2m,
      feels_like_c: c.apparent_temperature,
      humidity_percent: c.relative_humidity_2m,
      wind_kmh: c.wind_speed_10m,
      precipitation_mm: c.precipitation,
    },
    forecast: (w.daily?.time ?? []).map((day: string, i: number) => ({
      date: day,
      condition: WMO[w.daily.weather_code[i]] ?? "",
      min_c: w.daily.temperature_2m_min[i],
      max_c: w.daily.temperature_2m_max[i],
      chance_of_rain_percent: w.daily.precipitation_probability_max?.[i],
    })),
    source: "Open-Meteo",
  };
}

function decodeEntities(s: string) {
  return s
    .replace(/<!\[CDATA\[|\]\]>/g, "")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)));
}

async function getNews(args: { topic?: string; region?: string }) {
  const edition = args.region === "world" ? "hl=en-US&gl=US&ceid=US:en" : "hl=en-IN&gl=IN&ceid=IN:en";
  const topic = args.topic?.trim().slice(0, 80);
  const url = topic
    ? `https://news.google.com/rss/search?q=${encodeURIComponent(`${topic} when:3d`)}&${edition}`
    : `https://news.google.com/rss?${edition}`;
  const res = await fetch(url, { signal: AbortSignal.timeout(10_000), headers: { "User-Agent": "Mozilla/5.0" } });
  if (!res.ok) throw new Error(`News feed returned ${res.status}`);
  const xml = await res.text();
  const items = [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].slice(0, 7).map((m) => {
    const block = m[1];
    const rawTitle = decodeEntities(block.match(/<title>([\s\S]*?)<\/title>/)?.[1] ?? "");
    const source = decodeEntities(block.match(/<source[^>]*>([\s\S]*?)<\/source>/)?.[1] ?? "");
    const headline = source && rawTitle.endsWith(` - ${source}`) ? rawTitle.slice(0, -(source.length + 3)) : rawTitle;
    const pub = block.match(/<pubDate>([\s\S]*?)<\/pubDate>/)?.[1];
    return { headline, source, published: pub ? new Date(pub).toISOString() : undefined };
  });
  if (!items.length) return { topic: topic ?? "top stories", headlines: [], note: "No recent articles found." };
  return { topic: topic ?? "top stories", edition: args.region === "world" ? "world" : "india", headlines: items, source: "Google News" };
}

async function getCompanyInfo(args: { topics?: string[] }) {
  const wanted = Array.isArray(args.topics) && args.topics.length ? args.topics : ["overview"];
  // "all" would be ~5,000 tokens, too much for free-tier per-request limits; give the core sections instead.
  const expanded = wanted.flatMap((t) => (t === "industries" ? ["clients", "case_studies"] : [t]));
  const keys = expanded.includes("all") ? ["overview", "services", "contact"] : expanded.filter((t) => t in COMPANY_SECTIONS);
  const chosen = (keys.length ? keys : ["overview"]).slice(0, 3);
  let budget = 9000; // characters (~2,250 tokens)
  const sections: Record<string, string> = {};
  for (const k of chosen) {
    const text = COMPANY_SECTIONS[k];
    if (budget <= 0) break;
    sections[k] = text.length > budget ? `${text.slice(0, budget)}…` : text;
    budget -= text.length;
  }
  return {
    source: "stackaisolutions.com and the Stack AI LinkedIn page",
    sections,
    ...(wanted.includes("all") ? { note: `Other topics available: ${COMPANY_TOPICS.filter((t) => !chosen.includes(t)).join(", ")}` } : {}),
  };
}

const EXECUTORS: Record<string, (args: never) => Promise<unknown>> = {
  get_company_info: getCompanyInfo,
  get_weather: getWeather,
  get_news: getNews,
};

/** Runs one tool call and returns a JSON string for the model (errors are returned, not thrown). */
export async function runTool(name: string, rawArgs: string): Promise<string> {
  const fn = EXECUTORS[name];
  if (!fn) return JSON.stringify({ error: `Unknown tool ${name}` });
  try {
    const args = rawArgs ? JSON.parse(rawArgs) : {};
    return JSON.stringify(await fn(args as never));
  } catch (err) {
    return JSON.stringify({ error: `The ${name} service is unavailable right now (${(err as Error).message}).` });
  }
}
