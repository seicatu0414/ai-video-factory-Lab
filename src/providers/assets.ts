import type { Config } from "../core/config";
import { fetchRetry } from "../core/net";
import type { Asset } from "../domain/schema";
import { htmlToText } from "./research";

export interface LicenseVerdict {
  ok: boolean;
  reason: string;
  creditRequired: boolean;
}

/** 許可リスト方式。判別できないライセンスは使わない。 */
export function judgeLicense(shortName: string, allowShareAlike: boolean): LicenseVerdict {
  const name = shortName.trim().toLowerCase().replace(/[-_]+/g, " ");
  const no = (reason: string) => ({ ok: false, reason, creditRequired: true });
  if (!name) return no("ライセンス不明");
  if (/\b(nc|nd|noncommercial|noderivs|fair use)\b/.test(name)) return no("商用利用または改変が制限される");
  if (/^(public domain|pd\b.*|cc0( 1\.0)?|cc zero)$/.test(name)) {
    return { ok: true, reason: "パブリックドメイン相当", creditRequired: false };
  }
  if (/^cc by [1-4]\.\d( [a-z]{2,6})?$/.test(name)) return { ok: true, reason: "表示(BY)", creditRequired: true };
  if (/^cc by sa [1-4]\.\d( [a-z]{2,6})?$/.test(name)) {
    return allowShareAlike
      ? { ok: true, reason: "表示-継承(BY-SA)を許可設定", creditRequired: true }
      : no("継承(SA)条件があるため既定では除外");
  }
  return no(`許可リストにないライセンス: ${shortName}`);
}

/** 表示に使える作者名を選ぶ。URLだけの欄は名前として扱わない。 */
export function authorName(attribution: string, artist: string, credit: string): string {
  for (const value of [attribution, artist, credit]) {
    const name = value
      .replace(/https?:\/\/\S+/g, " ")
      .replace(/\s+/g, " ")
      .trim();
    // 見出し語だけが残った場合(「Gallery:」等)は名前とみなさない
    if (name && !/^((gallery|source|photo|wellcome collection gallery.*?):?\s*|cc[- ]by.*)+$/i.test(name)) return name;
  }
  // Wellcome Collection は所蔵機関名の表示を求めている
  return /wellcome(collection|images)\.org/i.test(credit) ? "Wellcome Collection" : "";
}

export interface CommonsCandidate {
  asset: Omit<Asset, "id" | "file" | "sha256">;
  downloadUrl: string;
  extension: "jpg" | "png";
}

interface ImageInfo {
  url: string;
  thumburl?: string;
  descriptionurl: string;
  mime: string;
  width: number;
  height: number;
  extmetadata?: Record<string, { value: string }>;
}

export function toCandidate(title: string, info: ImageInfo, config: Config): CommonsCandidate | { rejected: string } {
  const meta = (key: string) => htmlToText(String(info.extmetadata?.[key]?.value ?? "")).trim();
  if (!["image/jpeg", "image/png", "image/tiff"].includes(info.mime)) return { rejected: `${title}: 非対応形式 ${info.mime}` };
  if (info.width < config.assets.minWidth) return { rejected: `${title}: 解像度不足 ${info.width}px` };
  const license = meta("LicenseShortName");
  const verdict = judgeLicense(license, config.assets.allowShareAlike);
  if (!verdict.ok) return { rejected: `${title}: ${verdict.reason} (${license || "-"})` };
  if (meta("Restrictions")) return { rejected: `${title}: 追加の利用制限あり (${meta("Restrictions")})` };
  const author = authorName(meta("Attribution"), meta("Artist"), meta("Credit"));
  if (verdict.creditRequired && !author) return { rejected: `${title}: 表示必須だが作者が不明` };
  const downloadUrl = info.thumburl ?? info.url;
  const name = title.replace(/^File:/, "").replace(/\.[a-z]+$/i, "");
  const shortAuthor = (author || "作者不詳").replace(/\s+/g, " ").slice(0, 80);
  return {
    downloadUrl,
    extension: /\.png($|\?)/i.test(downloadUrl) ? "png" : "jpg",
    asset: {
      kind: "commons",
      sourceUrl: info.descriptionurl,
      title: name,
      author: shortAuthor,
      license,
      licenseUrl: meta("LicenseUrl"),
      creditRequired: verdict.creditRequired,
      modificationAllowed: true,
      commercialAllowed: true,
      credit: `${shortAuthor} / ${license} / Wikimedia Commons`,
      width: info.width,
      height: info.height,
      retrievedAt: new Date().toISOString(),
    },
  };
}

export class CommonsAssets {
  constructor(private readonly config: Config) {}

  async find(
    query: string,
    exactFile: string | undefined,
  ): Promise<{ candidates: CommonsCandidate[]; rejected: string[] }> {
    const url = new URL("https://commons.wikimedia.org/w/api.php");
    url.search = new URLSearchParams({
      action: "query",
      format: "json",
      formatversion: "2",
      prop: "imageinfo",
      iiprop: "url|mime|size|extmetadata",
      iiurlwidth: "1920",
      ...(exactFile
        ? { titles: exactFile.startsWith("File:") ? exactFile : `File:${exactFile}` }
        : { generator: "search", gsrnamespace: "6", gsrlimit: "15", gsrsearch: `${query} filetype:bitmap` }),
    }).toString();
    const res = await fetchRetry(url.toString(), { headers: { "user-agent": this.config.channel.userAgent } });
    const body = (await res.json()) as {
      query?: { pages?: { title: string; index?: number; imageinfo?: ImageInfo[] }[] };
    };
    const candidates: CommonsCandidate[] = [];
    const rejected: string[] = [];
    for (const page of (body.query?.pages ?? []).sort((a, b) => (a.index ?? 0) - (b.index ?? 0))) {
      const info = page.imageinfo?.[0];
      if (!info) {
        rejected.push(`${page.title}: 見つかりません`);
        continue;
      }
      const result = toCandidate(page.title, info, this.config);
      if ("rejected" in result) rejected.push(result.rejected);
      else candidates.push(result);
    }
    return { candidates, rejected };
  }

  async download(candidate: CommonsCandidate): Promise<Buffer> {
    const res = await fetchRetry(candidate.downloadUrl, {
      headers: { "user-agent": this.config.channel.userAgent },
    });
    return Buffer.from(await res.arrayBuffer());
  }
}
