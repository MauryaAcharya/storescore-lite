export type CheckId =
  | 'schema' | 'price' | 'availability' | 'consistency' | 'basics' | 'ids'
  | 'shipping' | 'returns' | 'reviews'
  | 'robots' | 'nojs' | 'llms' | 'endpoint'
  | 'ttfb' | 'meta' | 'canonical';
export type GroupId = 'data' | 'purchase' | 'access' | 'hygiene';
export type Grade = 'A' | 'B' | 'C' | 'D' | 'F';

export interface CheckResult { id: CheckId; group: GroupId; label: string; max: number; got: number; detail: string; fix: string }
export interface Fix { id: CheckId; label: string; lost: number; fix: string; detail: string }

export interface ProductView {
  name: string; price: string | number; currency: string; availability: string; brand: string;
  image: string; sku: string; gtin: string;
  rating: { value: string | number; count: string | number | null } | null;
  shipping: boolean; returns: boolean; variants: number; offers: number;
}

export interface Result {
  url: string;
  /** 0 to 100. Scaled to the measurable points when some checks were skipped. */
  score: number;
  grade: Grade;
  product: ProductView;
  bots: { bot: string; allowed: boolean }[];
  groups: { id: GroupId; label: string; got: number; max: number }[];
  checks: CheckResult[];
  /** Checks that could not be measured, for example robots.txt for a local file. */
  skipped: CheckId[];
  /** Everything short of full marks, biggest loss first. */
  fixes: Fix[];
}
export interface HtmlResult extends Result { productPage: boolean }
export interface UrlResult extends HtmlResult { input: string; via: string; scoredAt: string }

export interface StoreResult {
  origin: string; method: string; error?: string;
  score?: number; grade?: Grade; spread?: { min: number; max: number };
  checks?: (CheckResult & { passRate: number })[];
  fixes?: (Fix & { passRate: number })[];
  worst?: { url: string; score: number };
  pages: { url: string; score?: number; grade?: Grade; name?: string; error?: string }[];
}

/** Score HTML you already have. No network. */
export function scoreHtml(html: string, options?: { url?: string; robots?: string }): HtmlResult;
/** Fetch and score one page. Set allowPrivate only for your own dev server, never for URLs typed by visitors. */
export function scoreUrl(url: string, options?: { follow?: boolean; allowSitemap?: boolean; allowPrivate?: boolean }): Promise<UrlResult>;
/** Sample n products from the store's sitemap and average them. */
export function scoreStore(url: string, options?: { n?: number; concurrency?: number; allowPrivate?: boolean }): Promise<StoreResult>;
/** The pure scorer behind the others. */
export function analyze(input: {
  html: string; url: string; robots?: string; skip?: CheckId[];
  extras?: { ttfb?: number; llms?: boolean; endpoint?: string; robotsFound?: boolean };
}): Result;
export function grade(score: number): Grade;

export const CHECKS: ReadonlyArray<{ id: CheckId; group: GroupId; label: string; max: number; network?: boolean }>;
export const GROUPS: Record<GroupId, string>;
export const AI_BOTS: ReadonlyArray<string>;
export function parseRobots(text: string): { groups: { agents: string[]; rules: { allow: boolean; path: string }[] }[]; sitemaps: string[] };
export function robotsAllows(robots: string, bot: string, path: string): boolean;
