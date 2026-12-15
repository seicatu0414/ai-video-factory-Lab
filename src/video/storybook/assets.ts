/**
 * 場面が使う素材。人物は SVG(v2/folk.tsx の衣装付き Person)、紙片は public/avf/objects/<id>/cutout.png。
 * ここに載せた紙片がこの作品の依存素材になる。
 */
import { piece } from "./v2/sets";

/** 人物は衣装のキー(v2/folk.tsx CAST_V2) */
export const CAST = {
  ben: "ben",
  hannah: "hannah",
  paul: "paul",
  banks: "banks",
  dancerMan: "dancerMan",
  dancerWoman: "dancerWoman",
  townsman: "townsman",
  townswoman: "townswoman",
  family: "family",
  investor: "investor",
  engineer: "engineer",
  chipmaker: "chipmaker",
  tightrope: "tightrope",
  trader: "trader",
} as const;

export const PROPS = {
  musicBox: piece("fp_musicbox"),
  oven: piece("fp_oven"),
  bread: piece("fp_bread"),
  scroll: piece("fp_scroll"),
  house: piece("fp_house_a"),
  hats: piece("fp_hats"),
  lantern: piece("fp_lantern"),
  server: piece("fp_server"),
  bond: piece("fp_scroll"),
  moneybag: piece("fp_moneybag"),
  hatShop: piece("fp_hatshop"),
  stoneTower: piece("fp_skyscraper"),
  stiltHut: piece("fp_stilthut"),
} as const;

/** 舞台セット。":boom" ":bust" で好況・不況の姿 */
export const BACKGROUNDS = {
  town: "town",
  townBoom: "town:boom",
  townBust: "town:bust",
  bank: "bank",
  ballroom: "ballroom",
  datacenter: "datacenter",
  study: "study",
  suburb: "suburb",
  city: "city",
  townV: "town",
  ballroomV: "ballroom",
} as const;

/** この作品が使う紙片(依存関係の記録用) */
export const PIECES_USED = [
  "fp_bakery", "fp_hatshop", "fp_store", "fp_house_a", "fp_house_b", "fp_bank", "fp_church", "fp_tree", "fp_oven", "fp_bread", "fp_hats",
  "fp_scroll", "fp_moneybag", "fp_lantern", "fp_musicbox", "fp_server", "fp_coolingtower", "fp_crane", "fp_skyscraper", "fp_stilthut",
  "fp_suburb_house", "fp_fence", "fp_desk", "fp_bookshelf", "fp_window", "fp_counter", "fp_safe", "fp_chandelier", "fp_curtain",
] as const;
