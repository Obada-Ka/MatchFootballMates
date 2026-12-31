/** Key of the translated message for a failed action: a specific detail first, else the error code. */
export function errorMessageKey(code: string, message: string): { ns: "errors" | "admin.matches.errors"; key: string } {
  if (code === "VALIDATION" && (message === "NONEXISTENT_LOCAL_TIME" || message === "INVALID_LOCAL_TIME")) {
    return { ns: "admin.matches.errors", key: message };
  }
  return { ns: "errors", key: code };
}
