"use client";
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { call, getMe, logout as logoutApi, type AuthUser } from "@/lib/auth-client";

type AuthCtx = {
  user:           AuthUser | null;
  loading:        boolean;
  setUser:        (u: AuthUser | null) => void;
  logout:         () => Promise<void>;
  /** "filmId@filmName" entries. null while logged out or not yet loaded. */
  bookmarks:      string[] | null;
  toggleBookmark: (filmId: string, filmName: string) => Promise<void>;
};

const AuthContext = createContext<AuthCtx>({
  user: null,
  loading: true,
  setUser: () => {},
  logout: async () => {},
  bookmarks: null,
  toggleBookmark: async () => {},
});

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [bookmarks, setBookmarks] = useState<string[] | null>(null);
  const busy = useRef(false);
  const account = useRef<string | undefined>(undefined);

  useEffect(() => {
    getMe()
      .then(setUser)
      .catch(() => setUser(null))
      .finally(() => setLoading(false));
  }, []);

  // Reload bookmarks whenever the account changes: mount, login, logout
  useEffect(() => {
    account.current = user?.username;
    setBookmarks(null);
    if (!user) return;
    let cancelled = false;
    getMe()
      .then(u => { if (!cancelled && u) setBookmarks(u.bookmarks); })
      .catch(err => console.error("Failed to load bookmarks:", err));
    return () => { cancelled = true; };
  }, [user?.username]);

  const toggleBookmark = async (filmId: string, filmName: string) => {
    if (!user || !bookmarks || busy.current) return;
    busy.current = true;
    const owner = user.username;
    const prefix = `${filmId}@`;
    const exists = bookmarks.some(b => b.startsWith(prefix));
    setBookmarks(exists
      ? bookmarks.filter(b => !b.startsWith(prefix))
      : [...bookmarks, prefix + filmName]);
    try {
      // assumes call() returns parsed JSON and throws on HTTP errors
      const res = await call(`/api/auth/bookmarks/${filmId}`, exists
        ? { method: "DELETE" }
        : { method: "PUT", body: JSON.stringify({ filmName }) }) as { bookmarks: string[] };
      if (account.current === owner) setBookmarks(res.bookmarks);
    } catch (err) {
      console.error("Failed to update bookmark:", err);
      if (account.current === owner) setBookmarks(bookmarks);
    } finally {
      busy.current = false;
    }
  };

  const logout = async () => { await logoutApi(); setUser(null); };

  return (
    <AuthContext.Provider value={{ user, loading, setUser, logout, bookmarks, toggleBookmark }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
