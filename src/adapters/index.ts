import type { Adapter } from "../types.js";
import { ch } from "./ch.js";
import { cz } from "./cz.js";
import { ee } from "./ee.js";
import { fi } from "./fi.js";
import { fr } from "./fr.js";
import { gb } from "./gb.js";
import { ie } from "./ie.js";
import { il } from "./il.js";
import { lt } from "./lt.js";
import { lv } from "./lv.js";
import { no } from "./no.js";
import { pl } from "./pl.js";
import { ro } from "./ro.js";
import { sk } from "./sk.js";
import { tw } from "./tw.js";

/**
 * Built-in countries, alphabetical by country code.
 * Adding a country? Create `src/adapters/<code>.ts` and add it here.
 * See CONTRIBUTING.md → "Add a country".
 */
export const builtinAdapters: Adapter[] = [ch, cz, ee, fi, fr, gb, ie, il, lt, lv, no, pl, ro, sk, tw];

export { ch, cz, ee, fi, fr, gb, ie, il, lt, lv, no, pl, ro, sk, tw };
