"use client";
import { useState, useEffect } from "react";
import { User, UserRaw, Comment } from "@/types/objects";
import Link from "next/link";
import { motion } from "framer-motion";
import { useAuth } from "@/context/AuthContext";
import { deleteUser, editUser } from "@/lib/auth-client";
import { formatToMMDDYYYY } from "@/lib/utility";
import { useRouter } from "next/navigation";
import ReactLenis from "lenis/react";

const lenisOptions = { lerp: 0.2, syncTouch: true };

function UserEditor({ submitCallback }: { submitCallback: (username: string, link: string) => void }) {
    const { user, setUser, logout } = useAuth();
    const [loading, setLoading] = useState(false);
    const [deleting, setDeleting] = useState(false);
    const [submitText, setSubmitText] = useState<string | null>(null);
    const [deleteText, setDeleteText] = useState<string | null>(null);
    const [password, setPassword] = useState("");
    const router = useRouter();

    const [link, setLink] = useState(user?.link ?? "");
    const [username, setUsername] = useState(user?.username ?? "");

    useEffect(() => {
        if (user) {
            setLink(user.link ?? "");
            setUsername(user.username ?? "");
        }
    }, [user]);

    const handleSubmit = async (e: React.SubmitEvent) => {
        e.preventDefault();
        if (!user || !username) return;
        if (link && !/^https:\/\//i.test(link)) {
            setSubmitText("Link must begin with https://.");
            return;
        }
        setLoading(true);
        try {
            await editUser(link, username);
            setSubmitText("Profile updated!");
            setUser({ ...user, username, link });
            submitCallback(username, link);
            if (username !== user.username)
                router.push(`/users/${encodeURIComponent(encodeURIComponent(username))}`);
        } catch (err) {
            setSubmitText(err instanceof Error ? err.message : "Update failed");
        } finally {
            setLoading(false);
        }
    };

    const handleDelete = async (e: React.SubmitEvent) => {
        e.preventDefault();
        if (!user || password === "") return;
        setLoading(true);
        try {
            await deleteUser(password);
        } catch (err) {
            setDeleteText(err instanceof Error ? err.message : "Deletion failed");
            setLoading(false);
            return;
        }
        // The account is gone, so a failed logout request shouldn't report a failed deletion
        try {
            await logout();
        } catch {
            setUser(null);
        }
        router.push("/");
    };

    if (!user) return (
        <>
            <div>Error: you are not logged in.</div>
            <button onClick={() => router.push("/login")} className="ubu-linkout" aria-label="Log in">
                Log in
            </button>
        </>
    );

    return (
        <>
            <form onSubmit={handleSubmit} className="auth-form">
                <label>
                    <div>Username</div>
                    <input type="text" value={username} required autoComplete="username"
                        onChange={e => setUsername(e.target.value)} id="username"
                        autoCorrect="off"
                        autoCapitalize="off"
                        spellCheck="false"
                    />
                </label>
                <label>
                    <div>Link</div>
                    <input type="url" value={link} autoComplete="url"
                        onChange={e => setLink(e.target.value)} id="link"
                        autoCorrect="off"
                        autoCapitalize="off"
                        spellCheck="false"
                    />
                </label>
                {submitText && <div>{submitText}</div>}
                <button type="submit" className="ubu-linkout" disabled={loading} aria-label="Submit edits">
                    {loading ? "Working…" : "Submit"}
                </button>
            </form>

            <form className="auth-form" onSubmit={handleDelete}>
                <button type="button" className="ubu-linkout"
                    onClick={() => setDeleting(old => !old)}
                    aria-label="Delete account"
                >
                    Delete account
                </button>
                {deleting &&
                    <>
                        <label>
                            <div>Password</div>
                            <input type="password" value={password} autoComplete="current-password" required
                                onChange={e => setPassword(e.target.value)} id="confirm-delete"
                                autoCorrect="off"
                                autoCapitalize="off"
                                spellCheck="false"
                            />
                        </label>
                        {deleteText && <div>{deleteText}</div>}
                        <button
                            className="ubu-linkout" type="submit"
                            disabled={loading}
                            style={{ color: "tomato" }}
                            aria-label="Confirm account deletion"
                        >
                            Delete account forever
                        </button>
                    </>
                }
            </form>
        </>
    );
}

function BookmarkDisplay({ bookmarks, isOwner }: { bookmarks: string[]; isOwner: boolean }) {
    const { toggleBookmark } = useAuth();
    const [collapsed, setCollapsed] = useState(false);

    return (
        <div className="tabcontainer">
            <div className="tab0 tabs" onClick={() => setCollapsed(c => !c)}>
                <a>Bookmarks</a>
                <div className="collapse-trigger">{collapsed ? "+" : "×"}</div>
            </div>
            <motion.div
                animate={{ height: collapsed ? 0 : "auto", opacity: collapsed ? 0 : 1 }}
                initial={false}
                transition={{ duration: 0.28, ease: [0.4, 0, 0.2, 1] }}
                style={{ overflow: "hidden" }}
            >
                <div className="bookmarks-viewer">
                    {bookmarks.map(bookmark => {
                        // Split at the first "@" only, so film names may contain one
                        const at = bookmark.indexOf("@");
                        const filmId = bookmark.slice(0, at);
                        const filmName = bookmark.slice(at + 1);
                        return (
                            <div key={filmId} className="bookmark tabs">
                                <Link href={`/film/${filmId}`} className="linkout ubu-linkout tab1">
                                    {filmName}
                                </Link>
                                {isOwner && (
                                    <div className="linkout button"
                                        onClick={() => toggleBookmark(filmId, filmName)}>
                                        Remove
                                    </div>
                                )}
                            </div>
                        );
                    })}
                </div>
            </motion.div>
        </div>
    );
}

function CommentDisplay({ comments, isOwner, onDeleted }: {
    comments: Comment[];
    isOwner: boolean;
    onDeleted: (comment: Comment) => void;
}) {
    const [deleting, setDeleting] = useState(false);
    const [collapsed, setCollapsed] = useState(false);

    const commentCallback = async (comment: Comment) => {
        if (!confirm("Delete this comment?")) return;
        setDeleting(true);
        try {
            const res = await fetch(`https://api.ubutube.org/api/auth/comments`, {
                method: "DELETE",
                credentials: "include",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ film_id: comment.film_id, date: comment.date }),
            });
            if (res.ok) {
                onDeleted(comment);
            } else {
                const data: { error?: string } = await res.json();
                console.error("Delete failed:", data.error);
            }
        } catch (err) {
            console.error("Error deleting comment:", err);
        }
        setDeleting(false);
    };

    return (
        <div className="tabcontainer">
            <div className="tab0 tabs" onClick={() => setCollapsed(c => !c)}>
                <a>Comments</a>
                <div className="collapse-trigger">{collapsed ? "+" : "×"}</div>
            </div>
            <motion.div
                animate={{ height: collapsed ? 0 : "auto", opacity: collapsed ? 0 : 1 }}
                initial={false}
                transition={{ duration: 0.28, ease: [0.4, 0, 0.2, 1] }}
                style={{ overflow: "hidden" }}
            >
                <div>
                    {comments.map(commentIn => {
                        const { film_name, film_id, comment, date } = commentIn;
                        return (
                            <div key={`${film_id}-${date}`} className="comment tabs">
                                <div className="tab1">
                                    {"On "}
                                    <Link href={`/film/${film_id}`} className="linkout ubu-linkout">
                                        {film_name}
                                    </Link>
                                    {" — "}{formatToMMDDYYYY(date)}
                                </div>
                                <div className="tab1">
                                    {comment}
                                    {isOwner && (
                                        <div className="linkout button"
                                            onClick={() => { if (!deleting) commentCallback(commentIn); }}>
                                            Delete
                                        </div>
                                    )}
                                </div>
                            </div>
                        );
                    })}
                </div>
            </motion.div>
        </div>
    );
}

export default function UserViewer({ slug, initialData }: { slug: string; initialData: User | null }) {
    const { user, bookmarks } = useAuth();
    const decodedSlug = decodeURIComponent(slug);

    const [userData, setUserData] = useState<User | null>(initialData);
    const [loading, setLoading] = useState(!initialData);
    const [error, setError] = useState(false);
    const [editing, setEditing] = useState(false);

    // page.tsx renders this with key={userSlug}, so state resets between profiles
    useEffect(() => {
        if (initialData) return;
        let cancelled = false;
        fetch(`https://api.ubutube.org/api/users/${slug}`, { cache: "no-store" })
            .then(res => res.json())
            .then((data: { user: UserRaw; success: boolean }) => {
                if (cancelled) return;
                if (data.success && data.user) {
                    setUserData({
                        ...data.user,
                        bookmarks: data.user.bookmarks ?? [],
                        comments: data.user.comments ?? [],
                    });
                } else {
                    setError(true);
                }
            })
            .catch(() => { if (!cancelled) setError(true); })
            .finally(() => { if (!cancelled) setLoading(false); });
        return () => { cancelled = true; };
    }, [slug, initialData]);

    if (error) return <div className="about">User {decodedSlug} not found!</div>;

    const isOwner = !!user && user.username === userData?.username;
    // On your own profile, the auth context is the source of truth once loaded
    const shownBookmarks = (isOwner ? bookmarks : null) ?? userData?.bookmarks ?? [];
    const comments = userData?.comments ?? [];
    const safeLink = /^https?:\/\//i.test(userData?.link ?? "") ? userData?.link : undefined;

    const submitCallback = (username: string, link: string) => {
        setUserData(old => old && { ...old, username, link });
        setEditing(false);
    };

    const removeComment = (removed: Comment) => {
        setUserData(old => old && { ...old, comments: old.comments.filter(c => c !== removed) });
    };

    return (
        <div className="content-container">
            {loading && <div className="loader">Loading...</div>}
            <div className="viewer-title">
                {userData?.username} — User since {userData && formatToMMDDYYYY(userData.created_at)}
                {isOwner && (
                    <button
                        className="ubu-linkout"
                        onClick={() => setEditing(old => !old)}
                        aria-label="Edit profile"
                    >
                        {editing ? "Go back" : "Edit profile"}
                    </button>
                )}
            </div>
            <div style={{ opacity: loading ? 0 : 1 }} className="content-columns">
                <div className="content-left">
                    {editing ? (
                        <UserEditor submitCallback={submitCallback} />
                    ) : (
                        <a className="linkout ubu-linkout" href={safeLink}
                            target="_blank" rel="noopener noreferrer">
                            {userData?.link}
                        </a>
                    )}
                </div>
                {(shownBookmarks.length > 0 || comments.length > 0) && (
                    <ReactLenis data-lenis-prevent options={lenisOptions} className="content-right content-right-user">
                        {shownBookmarks.length > 0 && (
                            <BookmarkDisplay bookmarks={shownBookmarks} isOwner={isOwner} />
                        )}
                        {comments.length > 0 && (
                            <CommentDisplay comments={comments} isOwner={isOwner} onDeleted={removeComment} />
                        )}
                    </ReactLenis>
                )}
            </div>
        </div>
    );
}
