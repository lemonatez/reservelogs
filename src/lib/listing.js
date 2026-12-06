import * as cheerio from "cheerio";
import { politeFetch } from "./http.js";

const SCHEDULE_URL =
  "https://bookwalker.jp/schedule/?qsto=st1&qnot_bnst=1&detail=0&page=";

// Old schedule design (pre-2026-12) used .m-book-item cards with
// span.a-tag-LN / span.a-tag-other genre tags. Kept for reference:
// const ITEM_SELECTOR = ".m-book-item";
// const GENRE_BY_TAG_CLASS = {
//   "a-tag-LN": "ラノベ",
//   "a-tag-other": "新文芸",
// };

// Current schedule design uses .t-c-grid-shelf__item cards with
// li.t-o-genre-label labels.
const ITEM_SELECTOR = ".t-c-grid-shelf__item";
const GENRE_LABELS = new Set(["ラノベ", "新文芸"]);

const MAX_PAGES_SAFETY_CAP = 50;

async function crawlSchedulePages({ log = () => {} } = {}) {
  const items = new Map(); // uuid -> genreTag

  for (let page = 1; page <= MAX_PAGES_SAFETY_CAP; page++) {
    const url = `${SCHEDULE_URL}${page}`;
    log(`Fetching schedule page ${page}: ${url}`);
    const html = await politeFetch(url);
    const $ = cheerio.load(html);
    const blocks = $(ITEM_SELECTOR);

    if (blocks.length === 0) {
      log(`Page ${page} has no items, stopping pagination.`);
      break;
    }

    blocks.each((_, el) => {
      const $el = $(el);
      const genreTag = $el
        .find(".t-o-genre-label")
        .toArray()
        .map((label) => $(label).text().trim())
        .find((text) => GENRE_LABELS.has(text));
      if (!genreTag) return; // not ラノベ/新文芸 (e.g. 画集/ゲーム) - skip

      const uuid = $el.find("[data-uuid]").first().attr("data-uuid");
      if (!uuid) return;

      if (!items.has(uuid)) {
        items.set(uuid, genreTag);
      }
    });

    const pageText = $("body").text();
    const lastPageMatch = pageText.match(/(\d+)\s*件目\s*\/\s*全\s*(\d+)\s*件/);
    if (lastPageMatch) {
      const [, upTo, total] = lastPageMatch;
      if (Number(upTo) >= Number(total)) {
        log(`Reached last page (${upTo}/${total} items).`);
        break;
      }
    }
  }

  return [...items.entries()].map(([uuid, genreTag]) => ({
    uuid,
    lightNovelType: genreTag,
  }));
}

export { crawlSchedulePages };
