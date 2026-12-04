// A minimal stand-in for the cookie store of `next/headers`: what
// @supabase/ssr reads and writes. One jar is shared by a test file; call
// `clear()` between participants.
type Cookie = { name: string; value: string };

const cookies = new Map<string, string>();

export const cookieJar = {
  getAll(): Cookie[] {
    return [...cookies].map(([name, value]) => ({ name, value }));
  },
  get(name: string): Cookie | undefined {
    const value = cookies.get(name);
    return value === undefined ? undefined : { name, value };
  },
  set(name: string, value: string, options?: { maxAge?: number }) {
    // @supabase/ssr deletes a cookie by writing it with maxAge 0.
    if (value === "" || options?.maxAge === 0) {
      cookies.delete(name);
    } else {
      cookies.set(name, value);
    }
  },
  clear() {
    cookies.clear();
  },
};
