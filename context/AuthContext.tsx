"use client";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { getMe, logout as logoutApi, type AuthUser } from "@/lib/auth-client";

type AuthCtx = {
  user:    AuthUser | null;
  loading: boolean;
  setUser: (u: AuthUser | null) => void;
  logout:  () => Promise<void>;
  bookmarks: string[] | null;
};

const AuthContext = createContext<AuthCtx>({
  user: null, loading: true,
  setUser: () => {}, logout: async () => {},
  bookmarks: []
});

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user,    setUser]    = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);

  const [bookmarks, setBookmarks] = useState<string[] | null>(null);
  const busy = useRef(false);
  const account = useRef<string | undefined>(undefined);
  
  useEffect(() => {
    account.current = user?.username;
    setBookmarks(null);
    if (!user) return;
    let cancelled = false;
    getMe().then(u => { if (!cancelled && u) setBookmarks(u.bookmarks); });
    return () => { cancelled = true; };
  }, [user?.username]);
  
  const toggleBookmark = async (filmId: string, filmName: string) => {
    if (!user || !bookmarks || busy.current) return;
    busy.current = true;
    const owner = user.username;
    const prefix = `${filmId}@`;
    const exists = bookmarks.some(b => b.startsWith(prefix));
    setBookmarks(exists ? bookmarks.filter(b => !b.startsWith(prefix)) : [...bookmarks, prefix + filmName]);
    try {
      // assumes call() returns parsed JSON and throws on HTTP errors
      const res = await call(`/api/auth/bookmarks/${filmId}`, exists
        ? { method: "DELETE" }
        : { method: "PUT", body: JSON.stringify({ filmName }) }) as { bookmarks: string[] };
      if (account.current === owner) setBookmarks(res.bookmarks);
    } catch {
      if (account.current === owner) setBookmarks(bookmarks);
    } finally {
      busy.current = false;
    }
  };

  useEffect(() => {
    getMe().then(u => { 
      setUser(u); 
      setLoading(false); 
    });
  }, []);

  const logout = async () => { await logoutApi(); setUser(null); };

  return (
    <AuthContext.Provider value={{ user, loading, setUser, logout, bookmarks, setBookmarks }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
