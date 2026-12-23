export function testUrl() {
  const url = new URL(
    process.env.TEST_DATABASE_URL ?? "postgres://conversa:conversa@127.0.0.1:5457/conversa_test",
  );
  if (
    !["127.0.0.1", "localhost"].includes(url.hostname) ||
    !/^\/[a-z0-9_]+_test$/.test(url.pathname) ||
    url.search ||
    url.href === process.env.DATABASE_URL
  )
    throw new Error("Exige banco local separado com sufixo _test.");
  return url.href;
}
