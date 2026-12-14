// One list per API client and key for the tester's Sandbox lists (test IDs,
// test contacts): the server's catalogue changes only with a deploy, and going
// back and forth through a step asks again. A failed list (a 404 outside
// Sandbox and Development) offers nothing and is asked again next time.

const lists = new WeakMap<object, Map<string, Promise<unknown[]>>>();

export function cachedSandboxList<T>(api: object, key: string, load: () => Promise<T[]>): Promise<T[]> {
  let byKey = lists.get(api);
  if (!byKey) {
    byKey = new Map();
    lists.set(api, byKey);
  }
  let list = byKey.get(key) as Promise<T[]> | undefined;
  if (!list) {
    const cache = byKey;
    list = load().catch(() => {
      cache.delete(key);
      return [] as T[];
    });
    cache.set(key, list);
  }
  return list;
}
