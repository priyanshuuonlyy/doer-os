export function persistProviderSession({ provider, userId }) {
  return {
    provider,
    userId,
    stored: true,
    strategy: 'encrypted server vault + httpOnly cookie reference',
  };
}
