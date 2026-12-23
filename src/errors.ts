/** A problem the user can fix. Its message is printed, so it must not repeat option or environment values. */
export class StartupError extends Error {
  override readonly name = "StartupError";
}

/**
 * What to print when the process stops. Only messages written for the user are shown in full. Any
 * other error is reduced to its type and code, because its text may hold paths, input or file content.
 */
export function describeFatalError(error: unknown): string {
  if (error instanceof StartupError) {
    return error.message;
  }
  if (!(error instanceof Error)) {
    return "unexpected error";
  }
  const { code, syscall } = error as NodeJS.ErrnoException;
  const details = [code, syscall].filter((detail) => typeof detail === "string").join(" during ");
  return details ? `unexpected ${error.name} (${details})` : `unexpected ${error.name}`;
}
