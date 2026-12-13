export async function cookies() {
  const token = (globalThis as { __session?: string }).__session;
  return { get: (n: string) => (n === "styleai_session" && token ? { value: token } : undefined) };
}
