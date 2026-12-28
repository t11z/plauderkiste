export const PORT = Number(process.env.E2E_PORT ?? 18473);
/** localhost counts as a secure context, so passkeys work without TLS. */
export const ORIGIN = `http://localhost:${PORT}`;
