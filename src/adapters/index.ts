import type { Adapter } from "../types.js";
import { cz } from "./cz.js";
import { ee } from "./ee.js";
import { fi } from "./fi.js";
import { fr } from "./fr.js";
import { gb } from "./gb.js";
import { no } from "./no.js";
import { pl } from "./pl.js";
import { sk } from "./sk.js";

/**
 * Built-in countries, alphabetical by country code.
 * Adding a country? Create `src/adapters/<code>.ts` and add it here.
 * See CONTRIBUTING.md → "Add a country".
 */
export const builtinAdapters: Adapter[] = [cz, ee, fi, fr, gb, no, pl, sk];

export { cz, ee, fi, fr, gb, no, pl, sk };
