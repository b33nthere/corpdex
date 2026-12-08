/** ISO 3166-1 alpha-2 country code, upper case: "CZ", "NO", "GB"… */
export type CountryCode = string;

/**
 * - `active`: registered and operating
 * - `in-liquidation`: bankruptcy, liquidation or winding-up in progress
 * - `inactive`: dissolved, deleted or ceased
 * - `unknown`: the register doesn't say, or the adapter can't tell yet
 */
export type CompanyStatus = "active" | "in-liquidation" | "inactive" | "unknown";

export interface Address {
  /** The address as one line, as the register writes it. */
  formatted: string;
  street?: string;
  city?: string;
  postalCode?: string;
  country: CountryCode;
}

/** The same shape for every country. Fields a register doesn't provide are left out. */
export interface Company {
  country: CountryCode;
  /** The national identifier, normalized (e.g. "00006947", "0112038-9"). */
  id: string;
  /** What the identifier is called locally: "IČO", "SIREN", "Y-tunnus"… */
  idType: string;
  name: string;
  status: CompanyStatus;
  /** Legal form as the register names it ("Spółka akcyjna", "Osakeyhtiö"…). */
  legalForm?: string;
  address?: Address;
  /** Other national identifiers, e.g. `{ NIP: "…", REGON: "…" }` for Poland. */
  otherIds?: Record<string, string>;
  /** VAT number with country prefix, when the register reports one. */
  vatId?: string;
  /** Date of registration or founding, YYYY-MM-DD. */
  registeredOn?: string;
  /** Date of dissolution or deletion, YYYY-MM-DD. */
  dissolvedOn?: string;
  website?: string;
  /** Where the data came from. */
  source: {
    register: string;
    url: string;
    retrievedAt: string;
  };
}

/** A short result from a name search. Call `lookup()` for full details. */
export interface SearchResult {
  country: CountryCode;
  id: string;
  name: string;
  status: CompanyStatus;
  city?: string;
}

/** What adapters receive besides the identifier. */
export interface AdapterContext {
  /** JSON over HTTP with timeout, User-Agent and error mapping. Use this instead of `fetch`. */
  http: Http;
  /** API key for registers that need one (e.g. GB). */
  apiKey?: string;
  /** "Now", so tests can freeze time. */
  now: Date;
}

export interface HttpRequest {
  method?: "GET" | "POST";
  headers?: Record<string, string>;
  /** JSON body (sent as POST unless `method` says otherwise). */
  body?: unknown;
  /** A body sent as-is, e.g. a SOAP envelope. Set the content-type in `headers`. */
  rawBody?: string;
  /** `"text"` returns the body as a string instead of parsing JSON. Default `"json"`. */
  responseType?: "json" | "text";
  /** Error statuses whose body should still be returned (e.g. SOAP faults on HTTP 500). */
  okStatus?: number[];
  /** Status codes that mean "not found" and should return `null` instead of throwing. Default `[404]`. */
  notFound?: number[];
}

export type Http = <T = unknown>(url: string, request?: HttpRequest) => Promise<T | null>;

/**
 * One country. See CONTRIBUTING.md → "Add a country".
 */
export interface Adapter {
  country: CountryCode;
  /** Name of the register, e.g. "ARES (Czech Ministry of Finance)". */
  register: string;
  /** Public website of the register, shown to users. */
  registerUrl: string;
  /** Local name of the identifier: "IČO", "KRS", "SIREN"… */
  idType: string;
  /** An example identifier (format only), shown in help texts. */
  idExample: string;
  /** `true` if the register needs an API key (pass `apiKeys: { GB: "…" }`). */
  needsApiKey?: boolean;
  /** Clean up user input ("0011 2038 9" → "0112038-9"). Return `null` if it can't be this kind of id. */
  normalize(input: string): string | null;
  /** Check digit / format validation, no network. Receives the normalized id. */
  validate(id: string): boolean;
  /** Fetch one company. Return `null` when the register has no such id. */
  lookup(id: string, ctx: AdapterContext): Promise<Company | null>;
  /** Optional: search by name. */
  search?(query: string, ctx: AdapterContext, limit: number): Promise<SearchResult[]>;
}

export interface VatCheck {
  /** `true` if VIES reports the number as valid right now. */
  valid: boolean;
  country: CountryCode;
  /** Number without the country prefix. */
  number: string;
  /** Full VAT id, e.g. "CZ12345679". */
  vatId: string;
  name?: string;
  address?: string;
  checkedAt: string;
}
