export type ErrorCode =
  /** No adapter for this country yet. */
  | "unsupported-country"
  /** The adapter for this country can't do this (e.g. search by name). */
  | "unsupported-operation"
  /** The identifier fails the format or check-digit test. Nothing was sent. */
  | "invalid-id"
  /** This register needs an API key and none was given. */
  | "needs-api-key"
  /** The register refused the request because of too many requests. */
  | "rate-limited"
  /** No answer in time. */
  | "timeout"
  /** The register is down or returned something unexpected. */
  | "unavailable";

const MESSAGES: Record<ErrorCode, string> = {
  "unsupported-country": "This country isn't supported yet.",
  "unsupported-operation": "This isn't supported for this country yet.",
  "invalid-id": "This identifier isn't valid for this country.",
  "needs-api-key": "This register needs an API key.",
  "rate-limited": "The register is limiting requests. Try again later.",
  timeout: "The register didn't answer in time.",
  unavailable: "The register is unavailable or returned an unexpected answer.",
};

/** Every error thrown on purpose by this library. Check `code` rather than `message`. */
export class RegistryError extends Error {
  constructor(
    public readonly code: ErrorCode,
    detail?: string,
    public readonly country?: string,
  ) {
    super(detail ? `${MESSAGES[code]} ${detail}` : MESSAGES[code]);
    this.name = "RegistryError";
  }
}
