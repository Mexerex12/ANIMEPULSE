export interface FeedItem {
  title: string;
  link: string;
  summary: string | null;
  publishedAt: string;
  imageUrl: string | null;
}

export function parseFeed(xml: string): FeedItem[] {
  if (typeof DOMParser !== "undefined") return parseFeedWithDom(xml);
  return parseFeedWithRegex(xml);
}

function parseFeedWithDom(xml: string): FeedItem[] {
  const doc = new DOMParser().parseFromString(xml, "text/xml");
  const rssItems = Array.from(doc.querySelectorAll("item"));
  const atomEntries = Array.from(doc.querySelectorAll("entry"));

  if (rssItems.length > 0) {
    return rssItems.map((item) => ({
      title: textFrom(item, "title") ?? "",
      link: textFrom(item, "link") ?? textFrom(item, "guid") ?? "",
      summary: stripHtml(textFrom(item, "description") ?? textFrom(item, "content\\:encoded")),
      publishedAt: toIsoDate(textFrom(item, "pubDate") ?? textFrom(item, "dc\\:date")),
      imageUrl: imageFrom(item),
    })).filter(isUsefulItem);
  }

  return atomEntries.map((entry) => ({
    title: textFrom(entry, "title") ?? "",
    link: entry.querySelector("link")?.getAttribute("href") ?? textFrom(entry, "id") ?? "",
    summary: stripHtml(textFrom(entry, "summary") ?? textFrom(entry, "content")),
    publishedAt: toIsoDate(textFrom(entry, "published") ?? textFrom(entry, "updated")),
    imageUrl: imageFrom(entry),
  })).filter(isUsefulItem);
}

function parseFeedWithRegex(xml: string): FeedItem[] {
  const blocks = matchBlocks(xml, "item");
  const atomBlocks = blocks.length > 0 ? [] : matchBlocks(xml, "entry");
  const selected = blocks.length > 0 ? blocks : atomBlocks;

  return selected.map((block) => ({
    title: firstTag(block, "title") ?? "",
    link: firstTag(block, "link") ?? firstAttr(block, "link", "href") ?? firstTag(block, "guid") ?? "",
    summary: stripHtml(firstTag(block, "description") ?? firstTag(block, "summary") ?? firstTag(block, "content:encoded")),
    publishedAt: toIsoDate(firstTag(block, "pubDate") ?? firstTag(block, "published") ?? firstTag(block, "updated")),
    imageUrl: firstAttr(block, "media:thumbnail", "url") ?? firstAttr(block, "enclosure", "url"),
  })).filter(isUsefulItem);
}

function textFrom(node: Element, selector: string): string | null {
  const value = node.querySelector(selector)?.textContent?.trim();
  return value ? decodeEntities(value) : null;
}

function imageFrom(node: Element): string | null {
  return node.querySelector("media\\:thumbnail, media\\:content, enclosure")?.getAttribute("url") ?? null;
}

function isUsefulItem(item: FeedItem): boolean {
  return item.title.length > 0 && item.link.length > 0;
}

function matchBlocks(xml: string, tag: string): string[] {
  return Array.from(xml.matchAll(new RegExp(`<${tag}\\b[^>]*>([\\s\\S]*?)<\\/${tag}>`, "gi"))).map((m) => m[1]);
}

function firstTag(block: string, tag: string): string | null {
  const escaped = tag.replace(":", "\\:");
  const match = block.match(new RegExp(`<${escaped}\\b[^>]*>([\\s\\S]*?)<\\/${escaped}>`, "i"));
  return match ? decodeEntities(stripCdata(match[1]).trim()) : null;
}

function firstAttr(block: string, tag: string, attr: string): string | null {
  const escaped = tag.replace(":", "\\:");
  const match = block.match(new RegExp(`<${escaped}\\b[^>]*\\s${attr}=["']([^"']+)["'][^>]*>`, "i"));
  return match ? decodeEntities(match[1]) : null;
}

function stripCdata(value: string): string {
  return value.replace(/^<!\[CDATA\[/, "").replace(/\]\]>$/, "");
}

function stripHtml(value: string | null): string | null {
  if (!value) return null;
  const stripped = value
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return stripped ? decodeEntities(stripped) : null;
}

function toIsoDate(value: string | null): string {
  if (!value) return new Date().toISOString();
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? new Date().toISOString() : parsed.toISOString();
}

function decodeEntities(value: string): string {
  return value
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, "\"")
    .replace(/&#39;/g, "'")
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCharCode(Number.parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)));
}
