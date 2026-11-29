import React, { useCallback, useEffect, useState } from 'react';
import { Award, Heart, Share2, Trophy, UserPlus } from 'lucide-react';
import { apiRequest } from '../lib/api';
import type { LeaderboardEntry, SocialPost, UserProfile } from '../types';

interface CommunityViewProps {
  user: UserProfile;
}

export const CommunityView: React.FC<CommunityViewProps> = ({ user }) => {
  const [posts, setPosts] = useState<SocialPost[]>([]);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [period, setPeriod] = useState<'weekly' | 'alltime'>('weekly');
  const [caption, setCaption] = useState('');
  const [milestoneLabel, setMilestoneLabel] = useState('Weekly Milestone');
  const [friendHandle, setFriendHandle] = useState('');
  const [feedback, setFeedback] = useState('');
  const [loading, setLoading] = useState(true);

  const loadSocial = useCallback(async () => {
    try {
      const [feedRes, lbRes] = await Promise.all([
        apiRequest<{ posts: SocialPost[] }>('/api/social/feed'),
        apiRequest<{ leaderboard: LeaderboardEntry[] }>(`/api/social/leaderboard?period=${period}`),
      ]);
      setPosts(feedRes.posts);
      setLeaderboard(lbRes.leaderboard);
    } finally {
      setLoading(false);
    }
  }, [period]);

  useEffect(() => {
    void loadSocial();
  }, [loadSocial]);

  const handleSharePost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!caption.trim()) return;
    setFeedback('');
    try {
      await apiRequest('/api/social/posts', {
        method: 'POST',
        body: JSON.stringify({ caption, milestoneLabel }),
      });
      setCaption('');
      await loadSocial();
      setFeedback('Milestone shared with the community.');
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Unable to post update.');
    }
  };

  const handleExternalShare = async () => {
    const shareText = `Tracking my daily workouts on StridePulse (@${user.handle}). Join me on the weekly leaderboard!`;
    if (navigator.share) {
      try {
        await navigator.share({ title: 'StridePulse Milestone', text: shareText });
        return;
      } catch {
        // user cancelled share
      }
    }
    await navigator.clipboard.writeText(shareText);
    setFeedback('Shareable milestone text copied to clipboard.');
  };

  const handleCheer = async (postId: string) => {
    await apiRequest(`/api/social/posts/${postId}/cheer`, { method: 'POST' });
    await loadSocial();
  };

  const handleAddFriend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!friendHandle.trim()) return;
    setFeedback('');
    try {
      const res = await apiRequest<{ friend: { name: string; handle: string } }>('/api/social/friends', {
        method: 'POST',
        body: JSON.stringify({ handle: friendHandle }),
      });
      setFriendHandle('');
      await loadSocial();
      setFeedback(`Added @${res.friend.handle} to your friends leaderboard.`);
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Could not find that handle.');
    }
  };

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      {/* Social Feed & Share Composer */}
      <section className="space-y-5 lg:col-span-7">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between">
            <h1 className="font-display text-xl font-bold text-slate-900 dark:text-slate-100">
              Community Milestones
            </h1>
            <button
              type="button"
              onClick={() => void handleExternalShare()}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-200 px-3 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <Share2 className="h-3.5 w-3.5" />
              <span>Share Invite</span>
            </button>
          </div>

          <form onSubmit={handleSharePost} className="mt-4 space-y-3">
            <div className="flex flex-col gap-3 sm:flex-row">
              <input
                type="text"
                value={milestoneLabel}
                onChange={(e) => setMilestoneLabel(e.target.value)}
                placeholder="Milestone label (e.g., 7-Day Streak)"
                className="min-h-[44px] rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs text-slate-900 sm:w-48 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
              <input
                type="text"
                value={caption}
                onChange={(e) => setCaption(e.target.value)}
                placeholder="Share a workout win or consistency milestone..."
                className="flex-1 min-h-[44px] rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>
            <div className="flex items-center justify-between">
              <span className="text-xs text-slate-500 dark:text-slate-400">
                Posting as @{user.handle}
              </span>
              <button
                type="submit"
                className="min-h-[44px] rounded-xl bg-sky-600 px-4 text-xs font-semibold text-white hover:bg-sky-700"
              >
                Post Milestone
              </button>
            </div>
          </form>

          {feedback && (
            <p className="mt-3 text-xs font-medium text-sky-600 dark:text-sky-400">{feedback}</p>
          )}
        </div>

        <div className="space-y-3">
          {loading ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-6 text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900">
              Loading community milestones...
            </div>
          ) : (
            posts.map((post) => (
              <article
                key={post.id}
                className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    {post.author_avatar ? (
                      <img
                        src={post.author_avatar.startsWith('/src/') ? `.${post.author_avatar}` : post.author_avatar}
                        alt={post.author_name}
                        referrerPolicy="no-referrer"
                        className="h-10 w-10 rounded-full object-cover"
                      />
                    ) : (
                      <div className="flex h-10 w-10 items-center justify-center rounded-full bg-slate-200 text-xs font-bold text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                        {post.author_name.slice(0, 2).toUpperCase()}
                      </div>
                    )}
                    <div>
                      <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {post.author_name}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        @{post.author_handle} · {post.milestone_label} · {post.created_at.slice(0, 10)}
                      </p>
                    </div>
                  </div>
                  <Award className="h-4 w-4 text-amber-500 shrink-0" />
                </div>

                <p className="mt-3 text-sm leading-relaxed text-slate-700 dark:text-slate-200">
                  {post.caption}
                </p>

                <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => void handleCheer(post.id)}
                    className={`inline-flex min-h-[40px] items-center gap-2 rounded-xl px-3 text-xs font-semibold transition-colors ${
                      post.cheered_by_me
                        ? 'bg-rose-50 text-rose-600 dark:bg-rose-950/50 dark:text-rose-400'
                        : 'text-slate-600 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-800'
                    }`}
                  >
                    <Heart className={`h-4 w-4 ${post.cheered_by_me ? 'fill-current' : ''}`} />
                    <span className="font-mono tabular-nums">{post.cheers_count} Cheers</span>
                  </button>
                </div>
              </article>
            ))
          )}
        </div>
      </section>

      {/* Friends Leaderboard */}
      <section className="lg:col-span-5">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Trophy className="h-5 w-5 text-amber-500" />
              <h2 className="font-display text-lg font-bold text-slate-900 dark:text-slate-100">
                Friends Leaderboard
              </h2>
            </div>
            <div className="flex rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
              {(['weekly', 'alltime'] as const).map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setPeriod(p)}
                  className={`min-h-[36px] rounded-lg px-2.5 text-xs font-medium ${
                    period === p
                      ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-950 dark:text-white'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {p === 'weekly' ? '7 Days' : 'All-Time'}
                </button>
              ))}
            </div>
          </div>

          <form onSubmit={handleAddFriend} className="mt-4 flex gap-2">
            <input
              type="text"
              value={friendHandle}
              onChange={(e) => setFriendHandle(e.target.value)}
              placeholder="Add friend by @handle (e.g. ananyav)"
              className="flex-1 min-h-[44px] rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
            <button
              type="submit"
              aria-label="Add friend"
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-sky-500 dark:text-slate-950"
            >
              <UserPlus className="h-4 w-4" />
              <span>Follow</span>
            </button>
          </form>

          <div className="mt-4 divide-y divide-slate-100 dark:divide-slate-800">
            {leaderboard.map((entry, idx) => {
              const isMe = entry.id === user.id;
              return (
                <div
                  key={entry.id}
                  className={`flex min-h-[60px] items-center justify-between gap-3 py-3 ${
                    isMe ? 'bg-sky-50/60 -mx-2 px-2 rounded-xl dark:bg-sky-950/30' : ''
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="w-5 font-mono text-sm font-bold tabular-nums text-slate-500 dark:text-slate-400">
                      {idx + 1}
                    </span>
                    {entry.avatar_url ? (
                      <img
                        src={entry.avatar_url.startsWith('/src/') ? `.${entry.avatar_url}` : entry.avatar_url}
                        alt={entry.name}
                        referrerPolicy="no-referrer"
                        className="h-9 w-9 rounded-full object-cover shrink-0"
                      />
                    ) : (
                      <div className="flex h-9 w-9 items-center justify-center rounded-full bg-slate-200 text-xs font-bold text-slate-700 shrink-0 dark:bg-slate-800 dark:text-slate-200">
                        {entry.name.slice(0, 2).toUpperCase()}
                      </div>
                    )}
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {entry.name} {isMe ? '(You)' : ''}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        @{entry.handle} · {entry.active_days} active days
                      </p>
                    </div>
                  </div>
                  <div className="text-right font-mono tabular-nums shrink-0">
                    <p className="text-sm font-bold text-slate-900 dark:text-white">
                      {entry.total_minutes} min
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {entry.total_calories.toLocaleString()} kcal
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>
    </div>
  );
};
