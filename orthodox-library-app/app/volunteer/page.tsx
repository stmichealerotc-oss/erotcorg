'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import {
  getVolunteerAuthHeaders, getVolunteerToken, getVolunteerUser,
  setVolunteerToken, setVolunteerUser, clearVolunteerUser
} from '@/lib/auth';
import {
  fetchBlocks, fetchMyAssignments, submitReviewChanges,
  updateAssignmentStatus, submitBlocks
} from '@/lib/realApi';
import type { Assignment } from '@/lib/realApi';

const API_BASE = process.env.NEXT_PUBLIC_API_BASE_URL || 'http://localhost:3001';

const LANG_LABELS: Record<string, string> = {
  gez: "Ge'ez (ግዕዝ)",
  ti: 'Tigrinya (ትግርኛ)',
  en: 'English',
  am: 'Amharic (አማርኛ)',
  all: 'All Languages',
};

const LANG_PLACEHOLDER: Record<string, string> = {
  gez: 'ጽሑፍ ብግዕዝ...',
  ti: 'ጽሑፍ ብትግርኛ...',
  en: 'Enter English text...',
  am: 'ጽሑፍ ባማርኛ...',
};

interface BlockDraft {
  blockId: string | null;
  order: number;
  type: string;
  role: string;
  text: string; // single language text for this volunteer
  isRubric: boolean;
  originalText: string;
  originalType: string;
  originalRole: string;
  originalIsRubric: boolean;
}

export default function VolunteerPage() {
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [activeAssignment, setActiveAssignment] = useState<Assignment | null>(null);
  const [drafts, setDrafts] = useState<BlockDraft[]>([]);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');
  const [pendingAccessToken, setPendingAccessToken] = useState('');
  const initialized = useRef(false);

  const STORAGE_KEY = `volunteer_progress_${email}`;

  const loadAssignments = useCallback(async () => {
    const result = await fetchMyAssignments();
    setAssignments(result.data);
    if (result.error) {
      setMessage(`Could not load assignments: ${result.error}`);
    }
  }, []);

  useEffect(() => {
    if (initialized.current) return;
    initialized.current = true;

    const initialize = async () => {
      const params = new URLSearchParams(window.location.search);
      const verificationToken = params.get('verify');
      const accessToken = params.get('access');
      if (verificationToken || accessToken) {
        window.history.replaceState({}, '', window.location.pathname);
      }

      if (verificationToken) {
        setLoading(true);
        try {
          const res = await fetch(`${API_BASE}/api/volunteers/verification/verify`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ token: verificationToken })
          });
          const data = await res.json();
          setMessage(data.message || 'Email verification could not be completed');
        } catch {
          setMessage('Could not reach the server to verify your email');
        }
        setLoading(false);
        return;
      }

      if (accessToken) {
        setPendingAccessToken(accessToken);
        setMessage('Click below to complete sign-in from your email link.');
        return;
      }

      const user = getVolunteerUser();
      if (!user?.email || !getVolunteerToken()) return;

      setLoading(true);
      setEmail(user.email);
      try {
        const res = await fetch(`${API_BASE}/api/volunteers/me`, {
          headers: getVolunteerAuthHeaders(),
          cache: 'no-store'
        });
        const data = await res.json();
        if (data.success) {
          setName(data.data.name);
          setIsLoggedIn(true);
          await loadAssignments();
        } else {
          clearVolunteerUser();
          setMessage(data.message || 'Your sign-in expired. Request a new link.');
        }
      } catch {
        clearVolunteerUser();
        setMessage('Could not validate your sign-in. Please request a new link.');
      }
      setLoading(false);
    };

    void initialize();
  }, [loadAssignments]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setMessage('');
    try {
      const res = await fetch(`${API_BASE}/api/volunteers/access/request`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email })
      });
      const data = await res.json();
      setMessage(data.message || 'Could not request a sign-in link');
    } catch {
      setMessage('Could not reach the server to request a sign-in link');
    }
    setLoading(false);
  };

  const handleVerificationRequest = async () => {
    setLoading(true);
    setMessage('');
    try {
      const res = await fetch(`${API_BASE}/api/volunteers/verification/request`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email })
      });
      const data = await res.json();
      setMessage(data.message || 'Could not request verification');
    } catch {
      setMessage('Could not reach the server to request email verification');
    }
    setLoading(false);
  };

  const completeSignIn = async () => {
    if (!pendingAccessToken) return;
    setLoading(true);
    setMessage('');
    try {
      const res = await fetch(`${API_BASE}/api/volunteers/access/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: pendingAccessToken })
      });
      const data = await res.json();
      if (!data.success || !data.token || !data.user) {
        setMessage(data.message || 'Sign-in link is invalid or expired. Request a new one.');
        setPendingAccessToken('');
        setLoading(false);
        return;
      }
      setVolunteerToken(data.token);
      setVolunteerUser({ name: data.user.name, email: data.user.email, role: 'volunteer' });
      setEmail(data.user.email);
      setName(data.user.name);
      setPendingAccessToken('');
      setIsLoggedIn(true);
      await loadAssignments();
    } catch {
      setMessage('Could not complete sign-in. Request a new link and try again.');
    }
    setLoading(false);
  };

  const startAssignment = async (assignment: Assignment) => {
    setActiveAssignment(assignment);
    setMessage('');
    if (!(await updateAssignmentStatus(assignment.assignmentId))) {
      setMessage('Could not start this assignment. Your access may have expired; request a new sign-in link.');
      setActiveAssignment(null);
      return;
    }

    // Try to restore saved progress
    const saved = localStorage.getItem(STORAGE_KEY + '_' + assignment.assignmentId);
    if (saved) {
      const { drafts: savedDrafts, idx } = JSON.parse(saved);
      setDrafts(savedDrafts);
      setCurrentIdx(idx || 0);
      setMessage('📝 Resuming from where you left off');
      return;
    }

    // Initialize fresh drafts
    const fresh: BlockDraft[] = [];
    for (let i = assignment.startOrder; i <= assignment.endOrder; i++) {
      fresh.push({
        blockId: null, order: i, type: 'prayer', role: '', text: '', isRubric: false,
        originalText: '', originalType: 'prayer', originalRole: '', originalIsRubric: false
      });
    }
    setDrafts(fresh);
    setCurrentIdx(0);

    if (assignment.mode === 'review') {
      setLoading(true);
      const existing = await fetchBlocks(assignment.bookId, assignment.sectionId);
      const inRange = existing
        .filter(block => block.order >= assignment.startOrder && block.order <= assignment.endOrder)
        .sort((a, b) => a.order - b.order);
      const expectedCount = assignment.endOrder - assignment.startOrder + 1;
      if (inRange.length !== expectedCount) {
        setMessage('Could not load every block in this review range. Please contact an administrator.');
        setDrafts([]);
        setActiveAssignment(null);
        setLoading(false);
        return;
      }

      const reviewDrafts: BlockDraft[] = inRange.map(block => {
        const text = block.translations[assignment.language] || '';
        return {
          blockId: block.blockId,
          order: block.order,
          type: block.type || 'prayer',
          role: block.role || '',
          text,
          isRubric: Boolean(block.isRubric),
          originalText: text,
          originalType: block.type || 'prayer',
          originalRole: block.role || '',
          originalIsRubric: Boolean(block.isRubric)
        };
      });
      setDrafts(reviewDrafts);
      setLoading(false);
    }

  };

  const saveProgress = (newDrafts: BlockDraft[], idx: number) => {
    if (!activeAssignment) return;
    localStorage.setItem(
      STORAGE_KEY + '_' + activeAssignment.assignmentId,
      JSON.stringify({ drafts: newDrafts, idx })
    );
  };

  const updateDraft = (field: keyof BlockDraft, value: string | boolean) => {
    const updated = drafts.map((draft, index) =>
      index === currentIdx ? { ...draft, [field]: value } : draft
    );
    setDrafts(updated);
    saveProgress(updated, currentIdx);
  };

  const navigate = (dir: 1 | -1) => {
    const newIdx = currentIdx + dir;
    if (newIdx < 0 || newIdx >= drafts.length) return;
    setCurrentIdx(newIdx);
    saveProgress(drafts, newIdx);
  };

  const submitAll = async () => {
    if (!activeAssignment) return;
    setLoading(true);
    setMessage('');

    const lang = activeAssignment.language;
    const isAll = lang === 'all';

    if (activeAssignment.mode === 'review') {
      const changes = drafts.flatMap(d => {
        if (!d.blockId || (
          d.text === d.originalText &&
          d.role === d.originalRole &&
          d.type === d.originalType &&
          d.isRubric === d.originalIsRubric
        )) return [];
        return [{
          blockId: d.blockId,
          order: d.order,
          text: d.text,
          role: d.role,
          type: d.type,
          isRubric: d.isRubric
        }];
      });
      const success = await submitReviewChanges(activeAssignment.assignmentId, changes);
      if (success) {
        setMessage(`✅ Review submitted for administrator approval${changes.length ? ` (${changes.length} suggested change${changes.length === 1 ? '' : 's'})` : ' — no corrections suggested'}.`);
        localStorage.removeItem(STORAGE_KEY + '_' + activeAssignment.assignmentId);
        setTimeout(() => {
          setActiveAssignment(null);
          setDrafts([]);
          setCurrentIdx(0);
          loadAssignments();
        }, 2000);
      } else {
        setMessage('❌ Review submission failed. Please try again.');
      }
      setLoading(false);
      return;
    }

    const blocks = drafts.map((d) => ({
      blockId: `${activeAssignment.bookId}-${activeAssignment.sectionId}-${d.order}-${Date.now()}`,
      bookId: activeAssignment.bookId,
      sectionId: activeAssignment.sectionId,
      order: d.order,
      type: d.type,
      role: d.role,
      translations: isAll
        ? { gez: d.text, ti: d.text, en: d.text } // fallback for 'all'
        : { [lang]: d.text },
      isRubric: d.isRubric,
      isResponsive: false,
      metadata: {
        enteredBy: name,
        language: lang,
        enteredAt: new Date().toISOString()
      }
    }));

    const result = await submitBlocks(activeAssignment.assignmentId, blocks);

    if (result.success) {
      setMessage(`✅ Submitted ${result.count} blocks!`);
      localStorage.removeItem(STORAGE_KEY + '_' + activeAssignment.assignmentId);
      setTimeout(() => {
        setActiveAssignment(null);
        setDrafts([]);
        setCurrentIdx(0);
        loadAssignments();
      }, 2000);
    } else {
      setMessage('❌ Submission failed. Please try again.');
    }
    setLoading(false);
  };

  const statusColor = (s: string) => ({
    assigned: 'bg-gray-100 text-gray-700',
    'in-progress': 'bg-blue-100 text-blue-700',
    completed: 'bg-green-100 text-green-700',
    verified: 'bg-purple-100 text-purple-700',
  }[s] || 'bg-gray-100 text-gray-700');

  // ── Login Screen ──────────────────────────────────────────────────────────
  if (!isLoggedIn) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-green-900 to-green-700 flex items-center justify-center px-4">
        <div className="bg-white rounded-xl shadow-2xl p-8 w-full max-w-md">
          <div className="text-center mb-8">
            <div className="text-5xl mb-3">✝️</div>
            <h1 className="text-2xl font-bold text-green-900">Volunteer Portal</h1>
            <p className="text-gray-500 text-sm mt-1">
              Use your verified email to receive a one-time sign-in link.
            </p>
          </div>

          {message && (
            <div className="bg-blue-50 border border-blue-200 text-blue-800 px-4 py-3 rounded-lg mb-4 text-sm">
              {message}
            </div>
          )}

          {pendingAccessToken ? (
            <button
              type="button"
              onClick={completeSignIn}
              disabled={loading}
              className="w-full bg-green-600 text-white py-3 rounded-lg font-semibold hover:bg-green-700 disabled:opacity-50 transition"
            >
              {loading ? 'Signing in...' : 'Complete Sign In'}
            </button>
          ) : (
          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Email Address</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="your@email.com"
                required
                autoComplete="email"
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="w-full bg-green-600 text-white py-3 rounded-lg font-semibold hover:bg-green-700 disabled:opacity-50 transition"
            >
              {loading ? 'Sending...' : 'Email Me a Sign-In Link'}
            </button>
            <button
              type="button"
              onClick={handleVerificationRequest}
              disabled={loading || !email}
              className="w-full border border-green-300 text-green-700 py-2 rounded-lg text-sm font-medium hover:bg-green-50 disabled:opacity-50"
            >
              Resend Email Verification
            </button>
          </form>
          )}

          <p className="text-center text-sm text-gray-500 mt-6">
            New registrations must verify their email and wait for administrator approval.
          </p>
          <p className="text-center text-sm text-gray-500 mt-2">
            Contact your administrator if you need an assignment.
          </p>
        </div>
      </div>
    );
  }

  // ── Active Entry Screen ───────────────────────────────────────────────────
  if (activeAssignment && drafts.length > 0) {
    const draft = drafts[currentIdx];
    const lang = activeAssignment.language;
    const progress = Math.round(((currentIdx + 1) / drafts.length) * 100);
    const filledCount = activeAssignment.mode === 'review'
      ? drafts.filter(d => d.text !== d.originalText || d.role !== d.originalRole ||
          d.type !== d.originalType || d.isRubric !== d.originalIsRubric).length
      : drafts.filter(d => d.text.trim().length > 0).length;

    return (
      <div className="min-h-screen bg-gray-50 py-6 px-4">
        <div className="max-w-3xl mx-auto">
          <div className="bg-white rounded-xl shadow-lg p-6">

            {/* Header */}
            <div className="flex justify-between items-start mb-4">
              <div>
                <h1 className="text-xl font-bold text-gray-900">{activeAssignment.bookTitle}</h1>
                <p className="text-sm text-gray-500">
                  Section: <span className="font-medium">{activeAssignment.sectionId}</span>
                  {' · '}Language: <span className="font-medium text-green-700">{LANG_LABELS[lang] || lang}</span>
                  {activeAssignment.mode === 'review' && <span className="ml-2 text-amber-700 font-medium">· Review imported text</span>}
                </p>
              </div>
              <button
                onClick={() => {
                  if (confirm('Progress is saved. You can resume later.')) {
                    setActiveAssignment(null);
                  }
                }}
                className="text-sm text-gray-500 hover:text-gray-700 border border-gray-300 px-3 py-1 rounded-lg"
              >
                ← Back
              </button>
            </div>

            {/* Progress */}
            <div className="mb-5">
              <div className="flex justify-between text-xs text-gray-500 mb-1">
                <span>Block {currentIdx + 1} of {drafts.length}</span>
                <span>{filledCount}/{drafts.length} {activeAssignment.mode === 'review' ? 'changed' : 'filled'} · {progress}%</span>
              </div>
              <div className="w-full bg-gray-200 rounded-full h-2">
                <div className="bg-green-500 h-2 rounded-full transition-all" style={{ width: `${(filledCount / drafts.length) * 100}%` }} />
              </div>
            </div>

            {message && (
              <div className={`p-3 rounded-lg mb-4 text-sm ${
                message.startsWith('✅') ? 'bg-green-100 text-green-800' :
                message.startsWith('📝') ? 'bg-blue-100 text-blue-800' :
                'bg-red-100 text-red-800'
              }`}>
                {message}
              </div>
            )}

            {/* Verse metadata */}
            <div className="grid grid-cols-3 gap-3 mb-4">
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">Verse #</label>
                <input
                  type="number"
                  value={draft.order}
                  disabled
                  className="w-full px-3 py-2 border border-gray-200 rounded-lg bg-gray-50 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">Type</label>
                <select
                  value={draft.type}
                  onChange={(e) => updateDraft('type', e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-green-500 outline-none"
                >
                  <option value="prayer">Prayer</option>
                  <option value="dialogue">Dialogue</option>
                  <option value="hymn">Hymn</option>
                  <option value="reading">Reading</option>
                  <option value="rubric">Rubric</option>
                  <option value="response">Response</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">Role (optional)</label>
                <select
                  value={draft.role}
                  onChange={(e) => updateDraft('role', e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-green-500 outline-none"
                >
                  <option value="">— None —</option>
                  <option value="priest">Priest</option>
                  <option value="deacon">Deacon</option>
                  <option value="choir">Choir</option>
                  <option value="people">People</option>
                  <option value="all">All</option>
                </select>
              </div>
            </div>

            {/* Text entry - single language */}
            <div className="mb-4">
              <label className="block text-sm font-semibold text-gray-700 mb-2">
                {LANG_LABELS[lang] || lang}
                {draft.text.trim() && <span className="ml-2 text-green-600 text-xs">✓ filled</span>}
              </label>
              <textarea
                value={draft.text}
                onChange={(e) => updateDraft('text', e.target.value)}
                rows={4}
                placeholder={LANG_PLACEHOLDER[lang] || 'Enter text...'}
                className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 outline-none text-base resize-none"
                dir={lang === 'gez' || lang === 'ti' || lang === 'am' ? 'ltr' : 'ltr'}
              />
            </div>

            <label className="flex items-center gap-2 mb-5 text-sm text-gray-600">
              <input
                type="checkbox"
                checked={draft.isRubric}
                onChange={(e) => updateDraft('isRubric', e.target.checked)}
                className="w-4 h-4 rounded"
              />
              This is a rubric / instruction (not spoken text)
            </label>

            {/* Navigation */}
            <div className="flex gap-3">
              <button
                onClick={() => navigate(-1)}
                disabled={currentIdx === 0}
                className="px-5 py-2 border border-gray-300 rounded-lg text-sm hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed"
              >
                ← Prev
              </button>

              <button
                onClick={() => navigate(1)}
                disabled={currentIdx === drafts.length - 1}
                className="flex-1 bg-green-600 text-white py-2 rounded-lg text-sm hover:bg-green-700 disabled:opacity-40 disabled:cursor-not-allowed"
              >
                Next →
              </button>

              {currentIdx === drafts.length - 1 && (
                <button
                  onClick={submitAll}
                  disabled={loading}
                  className="px-5 py-2 bg-blue-600 text-white rounded-lg text-sm hover:bg-blue-700 disabled:opacity-50"
                >
                  {loading ? 'Submitting...' : activeAssignment.mode === 'review' ? 'Submit for Approval ✓' : 'Submit All ✓'}
                </button>
              )}
            </div>

            {/* Jump to verse */}
            <div className="mt-4 pt-4 border-t border-gray-100">
              <p className="text-xs text-gray-500 mb-2">Jump to verse:</p>
              <div className="flex flex-wrap gap-1">
                {drafts.map((d, i) => (
                  <button
                    key={i}
                    onClick={() => { setCurrentIdx(i); saveProgress(drafts, i); }}
                    className={`w-8 h-8 text-xs rounded ${
                      i === currentIdx ? 'bg-green-600 text-white' :
                      d.text.trim() ? 'bg-green-100 text-green-700' :
                      'bg-gray-100 text-gray-500'
                    }`}
                  >
                    {d.order}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ── Assignments List ──────────────────────────────────────────────────────
  return (
    <div className="min-h-screen bg-gray-50 py-8 px-4">
      <div className="max-w-3xl mx-auto">
        <div className="bg-white rounded-xl shadow-lg p-6">
          <div className="flex justify-between items-center mb-6">
            <div>
              <h1 className="text-2xl font-bold text-gray-900">My Assignments</h1>
              <p className="text-gray-500 text-sm">Welcome, {name}</p>
            </div>
            <button
              onClick={() => {
                clearVolunteerUser();
                setIsLoggedIn(false);
                setAssignments([]);
                setActiveAssignment(null);
                setDrafts([]);
                setName('');
                setEmail('');
              }}
              className="text-sm text-gray-500 hover:text-gray-700 border border-gray-200 px-3 py-1 rounded-lg"
            >
              Logout
            </button>
          </div>

          {message && (
            <div className="p-3 rounded-lg mb-4 text-sm bg-red-100 text-red-800">
              {message}
            </div>
          )}

          {assignments.length === 0 ? (
            <div className="text-center py-16">
              <div className="text-5xl mb-4">📋</div>
              <p className="text-gray-500 text-lg">No assignments yet</p>
              <p className="text-gray-400 text-sm mt-2">Contact your administrator to get assigned tasks</p>
            </div>
          ) : (
            <div className="space-y-4">
              {assignments.map((a) => {
                const pct = Math.round((a.progress.completedBlocks / a.progress.totalBlocks) * 100);
                return (
                  <div key={a.assignmentId} className="border border-gray-200 rounded-xl p-4 hover:shadow-md transition">
                    <div className="flex justify-between items-start mb-2">
                      <div>
                        <h3 className="font-semibold text-gray-900">{a.bookTitle}</h3>
                        <p className="text-sm text-gray-500">
                          Section: {a.sectionId} · Verses {a.startOrder}–{a.endOrder}
                        </p>
                        <p className="text-sm font-medium text-green-700 mt-0.5">
                          Language: {LANG_LABELS[a.language] || a.language}
                          {a.mode === 'review' && <span className="ml-2 text-amber-700">· Review imported text</span>}
                        </p>
                      </div>
                      <span className={`px-3 py-1 rounded-full text-xs font-semibold ${statusColor(a.status)}`}>
                        {a.status}
                      </span>
                    </div>

                    <div className="mb-3">
                      <div className="flex justify-between text-xs text-gray-500 mb-1">
                        <span>Progress</span>
                        <span>{a.progress.completedBlocks}/{a.progress.totalBlocks} · {pct}%</span>
                      </div>
                      <div className="w-full bg-gray-200 rounded-full h-1.5">
                        <div className="bg-green-500 h-1.5 rounded-full" style={{ width: `${pct}%` }} />
                      </div>
                    </div>

                    {a.notes && (
                      <p className="text-xs text-gray-500 italic mb-3">Note: {a.notes}</p>
                    )}

                    {a.status !== 'completed' && a.status !== 'verified' && (
                      <button
                        onClick={() => startAssignment(a)}
                        className="w-full bg-green-600 text-white py-2 rounded-lg text-sm font-semibold hover:bg-green-700 transition"
                      >
                        {a.status === 'in-progress' ? '▶ Continue Working' : '▶ Start Working'}
                      </button>
                    )}

                    {(a.status === 'completed' || a.status === 'verified') && (
                      <div className="text-center text-sm text-green-600 font-medium py-2">
                        ✓ Completed — awaiting review
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
