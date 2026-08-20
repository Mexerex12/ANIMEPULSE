import { jikanNewsProvider } from "@/providers/jikan/JikanNewsProvider";
import {
  animeCornerNewsProvider,
  animeNewsNetworkInterestProvider,
  animeNewsNetworkProvider,
  crunchyrollNewsProvider,
  otakuNewsProvider,
} from "@/providers/rss/RssNewsProvider";
import { googleNewsProvider } from "@/providers/rss/GoogleNewsProvider";
import type { NewsProvider } from "@/providers/types";

export const newsProviders: NewsProvider[] = [
  jikanNewsProvider,
  googleNewsProvider,
  animeNewsNetworkProvider,
  animeNewsNetworkInterestProvider,
  animeCornerNewsProvider,
  otakuNewsProvider,
  crunchyrollNewsProvider,
];
