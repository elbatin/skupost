export type ClaimErrorCode =
  | "unauthenticated"
  | "claim_not_found"
  | "claim_taken"
  | "claim_invalid";

export const CLAIM_MESSAGES: Record<ClaimErrorCode, string> = {
  unauthenticated: "Sign in to keep this generation.",
  claim_not_found:
    "This generation could not be found. Generate posts again after you sign in.",
  claim_taken:
    "This generation is already on another account. Generate posts after you sign in.",
  claim_invalid: "This generation link is not valid.",
};

export const CLAIM_STATUS: Record<ClaimErrorCode, number> = {
  unauthenticated: 401,
  claim_not_found: 404,
  claim_taken: 409,
  claim_invalid: 400,
};

export const CLAIM_UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/** Residual: UUID + owner-null claim is guessable; HMAC/TTL not added to keep ?claim= login working. */
