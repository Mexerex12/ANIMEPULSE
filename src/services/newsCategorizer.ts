import type { NewsCategory } from "@/types";

// Rule-based categorizer: matches keywords (English, since most source news
// is in English) against title + excerpt. Order matters — first match wins,
// ordered roughly by specificity so e.g. "movie trailer" -> "trailer" not "filme".
//
// This is intentionally kept as pure data + a pure function so it's easy to
// unit test and easy to later swap/augment with an LLM-based classifier
// (see `classifyWithAI` stub at the bottom) without touching call sites.

interface Rule {
  category: NewsCategory;
  keywords: RegExp[];
}

const RULES: Rule[] = [
  {
    category: "cancelamento",
    keywords: [/\bcancel(l)?ed\b/i, /\bcancellation\b/i, /\bdiscontinued\b/i, /\bcancelad[oa]\b/i],
  },
  {
    category: "atraso",
    keywords: [/\bdelay(ed)?\b/i, /\bpostponed\b/i, /\bpushed back\b/i, /\bhiatus\b/i, /\badiad[oa]\b/i, /\bhiato\b/i],
  },
  {
    category: "trailer",
    keywords: [/\btrailer\b/i, /\bteaser\b/i, /\bpv\b/i, /\bpromo(tional)? video\b/i],
  },
  {
    category: "premiacao",
    keywords: [/\bawards?\b/i, /\bnominat(ed|ion)\b/i, /\bwins?\b.*\baward\b/i, /\bcrunchyroll anime awards\b/i, /\bpremiad[oa]\b/i, /\bindica(do|ção)\b/i],
  },
  {
    category: "streaming",
    keywords: [
      /\bnetflix\b/i, /\bcrunchyroll\b/i, /\bdisney\+?\b/i, /\bhidive\b/i, /\bhulu\b/i,
      /\blicens(e|ed|ing)\b/i, /\bsimulcast\b/i, /\bstreaming\b/i, /\bcoming to\b/i,
    ],
  },
  {
    category: "data_lancamento",
    keywords: [/\brelease date\b/i, /\bpremiere date\b/i, /\bpremieres? on\b/i, /\bdebuts? on\b/i, /\bdata de estreia\b/i, /\bestreia\b/i],
  },
  {
    category: "filme",
    keywords: [/\bmovie\b/i, /\bfilm\b/i, /\banime film\b/i, /\blive[- ]action\b/i, /\bfilme\b/i],
  },
  {
    category: "nova_temporada",
    keywords: [/\bnew season\b/i, /\bseason \d+\b/i, /\b2nd season\b/i, /\b3rd season\b/i, /\bsequel\b/i, /\bcour 2\b/i, /\bnova temporada\b/i],
  },
  {
    category: "temporada_confirmada",
    keywords: [/\bconfirmed\b.*\bseason\b/i, /\bgreen[- ]?lit\b/i, /\brenewed\b/i, /\btemporada confirmada\b/i],
  },
  {
    category: "elenco",
    keywords: [/\bcast\b/i, /\bvoice actor\b/i, /\bseiyuu\b/i, /\bjoins the cast\b/i, /\bstars as\b/i, /\belenco\b/i, /\bdublador/i],
  },
  {
    category: "producao",
    keywords: [
      /\bproduction\b/i, /\bstudio\b/i, /\bdirector\b/i, /\bstaff\b/i, /\bkey animation\b/i,
      /\banimation studio\b/i, /\bcomposer\b/i, /\bsoundtrack\b/i, /\bopening theme\b/i,
      /\bending theme\b/i, /\binterview\b/i, /\bentrevista\b/i, /\bprodu[cç][aã]o\b/i,
    ],
  },
  {
    category: "manga",
    keywords: [/\bmanga\b/i, /\blight novel\b/i, /\bchapter \d+\b/i, /\bvolume \d+\b/i, /\bmang[aá]\b/i],
  },
  {
    category: "evento",
    keywords: [/\banime expo\b/i, /\bcomic[- ]?con\b/i, /\bpanel\b/i, /\bconvention\b/i, /\bevent\b/i, /\blive event\b/i, /\bstage\b/i],
  },
  {
    category: "merchandise",
    keywords: [/\bmerchandise\b/i, /\bfigure\b/i, /\bfigma\b/i, /\bcollab(oration)?\b/i, /\bmerch\b/i, /\bplush\b/i],
  },
  {
    category: "episodio",
    keywords: [/\bepisode \d+\b/i, /\bep\.? \d+\b/i, /\bnew episode\b/i, /\baired\b/i, /\bepis[oó]dio\b/i],
  },
];

export function categorize(title: string, excerpt?: string | null): NewsCategory {
  const haystack = `${title} ${excerpt ?? ""}`;
  for (const rule of RULES) {
    if (rule.keywords.some((re) => re.test(haystack))) {
      return rule.category;
    }
  }
  return "outros";
}

/**
 * Placeholder seam for a future AI-based classifier. Intentionally not
 * implemented: wiring an LLM call requires a backend endpoint + API key
 * management, which is out of scope for the rule-based v1. Swapping this
 * in later just means changing what `categorizeNews` calls below.
 */
export async function classifyWithAI(_title: string, _excerpt: string | null): Promise<NewsCategory | null> {
  return null;
}

/** Main entry point used by providers/services: rules first, AI seam reserved for later. */
export async function categorizeNews(title: string, excerpt: string | null): Promise<NewsCategory> {
  const aiResult = await classifyWithAI(title, excerpt);
  if (aiResult) return aiResult;
  return categorize(title, excerpt);
}

export const CATEGORY_LABELS_PT: Record<NewsCategory, string> = {
  episodio: "Episódio",
  nova_temporada: "Nova Temporada",
  temporada_confirmada: "Temporada Confirmada",
  trailer: "Trailer",
  filme: "Filme",
  data_lancamento: "Data de Lançamento",
  producao: "Produção",
  elenco: "Elenco",
  manga: "Mangá",
  cancelamento: "Cancelamento",
  atraso: "Atraso",
  evento: "Evento",
  merchandise: "Merchandise",
  streaming: "Streaming",
  premiacao: "Premiação",
  outros: "Outros",
};
