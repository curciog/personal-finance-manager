// What is archived goes after what is in use, each part in the order it came, which is by name.
export function archivedLast<T extends { active: boolean }>(items: T[]): T[] {
  return [...items].sort((one, other) => Number(other.active) - Number(one.active));
}
