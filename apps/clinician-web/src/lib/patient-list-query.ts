type SearchParams = Record<string, string | string[] | undefined>;

/** The search text and page from a patient list's address. */
export function patientListQuery({ search, cursor }: SearchParams): { search?: string; cursor?: string } {
  return {
    ...(typeof search === 'string' && search.trim() ? { search } : {}),
    ...(typeof cursor === 'string' ? { cursor } : {}),
  };
}
