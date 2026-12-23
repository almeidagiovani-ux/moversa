export type RequestBackend = typeof fetch;
export async function requestJSON(
  fetcher: RequestBackend,
  endpoint: string,
  token: string,
  body: unknown,
): Promise<unknown> {
  const response = await fetcher(endpoint, {
    method: "POST",
    redirect: "error",
    signal: AbortSignal.timeout(14000),
    headers: { "Content-Type": "application/json", Authorization: "Bearer " + token },
    body: JSON.stringify(body),
  });
  // Não anexar conteúdo do provedor, prompt ou credencial a um erro.
  if (!response.ok) {
    await response.body?.cancel();
    throw new Error("HTTP " + response.status);
  }
  return response.json();
}
