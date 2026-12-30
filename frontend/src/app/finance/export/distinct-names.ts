/** Names by ID, where a name that others also have gets a number, for example "Ana (2)". */
export function distinctNames(
  ids: string[],
  nameOf: (id: string) => string,
  reserved: string,
): Map<string, string> {
  const wanted = new Set(ids.map(nameOf));
  const taken = new Set([reserved]);
  return new Map(
    ids.map((id) => {
      const name = nameOf(id);
      let distinct = name;
      for (let number = 2; taken.has(distinct); number++) {
        // Someone may really be called "Ana (2)".
        if (!wanted.has(`${name} (${number})`)) distinct = `${name} (${number})`;
      }
      taken.add(distinct);
      return [id, distinct];
    }),
  );
}
