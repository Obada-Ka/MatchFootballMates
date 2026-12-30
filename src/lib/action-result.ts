import { isDomainError, type ErrorCode } from "@/server/errors";

export type ActionResult<T> =
  | { ok: true; data: T }
  | { ok: false; code: ErrorCode; message: string };

/** Runs `fn`; a DomainError becomes a failed result, any other error is rethrown. */
export async function toActionResult<T>(
  fn: () => Promise<T>,
): Promise<ActionResult<T>> {
  try {
    return { ok: true, data: await fn() };
  } catch (e) {
    if (isDomainError(e)) {
      return { ok: false, code: e.code, message: e.message };
    }
    throw e;
  }
}
