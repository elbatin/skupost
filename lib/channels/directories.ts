export type Directory = {
  name: string;
  url: string;
  submitUrl: string;
  pricing: "free" | "paid" | "freemium";
  note: string;
};

export const DIRECTORIES: Directory[] = [
  {
    name: "There's An AI For That",
    url: "https://theresanaiforthat.com",
    submitUrl: "https://theresanaiforthat.com/submit/",
    pricing: "paid",
    note: "Paid listing; featured placements cost extra.",
  },
  {
    name: "Futurepedia",
    url: "https://www.futurepedia.io",
    submitUrl: "https://www.futurepedia.io/submit-tool",
    pricing: "freemium",
    note: "Free submission queue; paid options to skip the line.",
  },
  {
    name: "Toolify",
    url: "https://www.toolify.ai",
    submitUrl: "https://www.toolify.ai/submit",
    pricing: "freemium",
    note: "Free basic listing; paid promotion available.",
  },
  {
    name: "SaaSHub",
    url: "https://www.saashub.com",
    submitUrl: "https://www.saashub.com/services/submit",
    pricing: "free",
    note: "Free alternative listing.",
  },
  {
    name: "AlternativeTo",
    url: "https://alternativeto.net",
    submitUrl: "https://alternativeto.net/manage/new/",
    pricing: "free",
    note: "Free listing; account required.",
  },
  {
    name: "BetaList",
    url: "https://betalist.com",
    submitUrl: "https://betalist.com/submit",
    pricing: "freemium",
    note: "Free queue is slow; paid skip-the-line option.",
  },
  {
    name: "Uneed",
    url: "https://www.uneed.best",
    submitUrl: "https://www.uneed.best/submit-a-tool",
    pricing: "freemium",
    note: "Free queue plus paid boost.",
  },
  {
    name: "Microlaunch",
    url: "https://microlaunch.net",
    submitUrl: "https://microlaunch.net/submit",
    pricing: "free",
    note: "Free launch listing.",
  },
  {
    name: "Product Hunt",
    url: "https://www.producthunt.com",
    submitUrl: "https://www.producthunt.com/posts/new",
    pricing: "free",
    note: "Free launch; schedule a hunter for reach.",
  },
  {
    name: "Indie Hackers",
    url: "https://www.indiehackers.com",
    submitUrl: "https://www.indiehackers.com/products/new",
    pricing: "free",
    note: "Free product page plus community posts.",
  },
  {
    name: "Launching Next",
    url: "https://www.launchingnext.com",
    submitUrl: "https://www.launchingnext.com/submit/",
    pricing: "free",
    note: "Free startup submission.",
  },
];

export type DirectoryState = "up" | "bot_protected" | "dead";

export type DirectoryCheck = Directory & { state: DirectoryState; status: number | null };

const DEAD_STATUSES = new Set([404, 410]);

export function classifyStatus(status: number | null): DirectoryState {
  if (status === null || DEAD_STATUSES.has(status)) return "dead";
  if (status === 403 || status === 429 || status === 503) return "bot_protected";
  return "up";
}

const CHECK_TIMEOUT_MS = 8_000;

export async function checkDirectories(
  fetchImpl: typeof fetch = fetch,
): Promise<DirectoryCheck[]> {
  return Promise.all(
    DIRECTORIES.map(async (dir) => {
      try {
        const res = await fetchImpl(dir.url, {
          method: "GET",
          redirect: "follow",
          signal: AbortSignal.timeout(CHECK_TIMEOUT_MS),
          headers: { "user-agent": "skupost-channel-finder" },
        });
        return { ...dir, state: classifyStatus(res.status), status: res.status };
      } catch {
        return { ...dir, state: "dead", status: null };
      }
    }),
  );
}
