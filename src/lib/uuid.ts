const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Checks the shape only: an invalid id would make PostgreSQL throw 22P02. */
export function isUuid(value: string): boolean {
  return UUID.test(value);
}
