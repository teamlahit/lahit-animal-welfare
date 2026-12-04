'use client';

import { useState, useEffect, useMemo, useRef } from 'react';
import { Check, X, Trash2, Mail, Phone, MapPin, Heart, Search, UserRound, Clock3, ArrowUpRight, Copy } from 'lucide-react';

function formatApplicationDate(value) {
  if (!value) return 'Date unavailable';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Date unavailable';
  return new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }).format(date);
}

export default function AdminVolunteers() {
  const [volunteers, setVolunteers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [activeVolunteer, setActiveVolunteer] = useState(null);
  const [actionMessage, setActionMessage] = useState('');
  const detailDialogRef = useRef(null);
  const deleteDialogRef = useRef(null);
  const resendDialogRef = useRef(null);
  const [processingId, setProcessingId] = useState(null);
  const [deletingId, setDeletingId] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [inviteLink, setInviteLink] = useState(null);
  const [inviteMessage, setInviteMessage] = useState({ type: '', text: '' });
  const [invitingId, setInvitingId] = useState(null);
  const [resendingId, setResendingId] = useState(null);
  const [resendTarget, setResendTarget] = useState(null);

  useEffect(() => {
    fetchVolunteers();
  }, []);

  useEffect(() => {
    const dialog = detailDialogRef.current;
    if (!dialog) return;
    if (activeVolunteer && !dialog.open) dialog.showModal();
    if (!activeVolunteer && dialog.open) dialog.close();
  }, [activeVolunteer]);

  useEffect(() => {
    const deleteDialog = deleteDialogRef.current;
    const resendDialog = resendDialogRef.current;
    if (deleteDialog) {
      if (deleteTarget && !deleteDialog.open) deleteDialog.showModal();
      if (!deleteTarget && deleteDialog.open) deleteDialog.close();
    }
    if (resendDialog) {
      if (resendTarget && !resendDialog.open) resendDialog.showModal();
      if (!resendTarget && resendDialog.open) resendDialog.close();
    }
  }, [deleteTarget, resendTarget]);

  async function fetchVolunteers() {
    try {
      const res = await fetch('/api/volunteers');
      const data = await res.json();
      if (data.success) {
        setVolunteers(data.data);
      } else {
        setActionMessage(data.error || 'Could not load volunteer applications. Try refreshing the page.');
      }
    } catch (error) {
      console.error('Error fetching volunteers:', error);
      setActionMessage('Could not load volunteer applications. Try refreshing the page.');
    } finally {
      setLoading(false);
    }
  }

  async function updateStatus(id, status) {
    setProcessingId(id);
    setActionMessage('');
    const previousStatus = volunteers.find(v => v._id === id)?.status;
    setVolunteers(prev => prev.map(v => 
      v._id === id ? { ...v, status } : v
    ));

    try {
      const res = await fetch(`/api/volunteers/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status })
      });
      const data = await res.json();
      if (!data.success) {
        setVolunteers(prev => prev.map(v => 
          v._id === id ? { ...v, status: previousStatus } : v
        ));
        setActionMessage(data.error || 'Could not update this application.');
      } else window.dispatchEvent(new Event('volunteers-changed'));
    } catch (error) {
      console.error('Error updating status:', error);
      setVolunteers(prev => prev.map(v => 
        v._id === id ? { ...v, status: previousStatus } : v
      ));
      setActionMessage('Could not update this application.');
    } finally {
      setProcessingId(null);
    }
  }

   async function approveAndInvite(id) {
    setInvitingId(id);
    setInviteLink(null);
    setInviteMessage({ type: '', text: '' });
    setActionMessage('');
    try {
      const res = await fetch(`/api/volunteers/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'approve' }),
      });
      const data = await res.json();
      if (data.success) {
        setVolunteers(prev => prev.map(v => v._id === id ? { ...v, status: 'approved' } : v));
        window.dispatchEvent(new Event('volunteers-changed'));
        setInviteLink(data.data?.setNewPasswordLink || null);
        setInviteMessage({
          type: data.data?.mailSent || data.data?.setNewPasswordLink ? 'success' : 'error',
          text: data.data?.mailSent
            ? 'Volunteer approved and account setup email sent.'
            : data.data?.setNewPasswordLink
            ? 'Email delivery is not configured; use the setup link below.'
            : 'Volunteer approved, but the account setup email could not be sent.',
        });
      }
      else setInviteMessage({ type: 'error', text: data.error || 'Could not approve volunteer.' });
    } catch (error) {
      console.error('Error approving volunteer:', error);
      setInviteMessage({ type: 'error', text: 'Could not approve volunteer.' });
    } finally {
      setInvitingId(null);
    }
  }

  async function resendInvite(id) {
    setResendingId(id);
    setInviteLink(null);
    setInviteMessage({ type: '', text: '' });
    setActionMessage('');
    try {
      const res = await fetch(`/api/volunteers/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'resend-invite' }),
      });
      const data = await res.json();
      if (data.success) {
        setInviteLink(data.data?.setNewPasswordLink || null);
        setInviteMessage({
          type: data.data?.mailSent || data.data?.setNewPasswordLink ? 'success' : 'error',
          text: data.data?.mailSent
            ? 'Account setup email re-sent to the volunteer.'
            : data.data?.setNewPasswordLink
            ? 'Email delivery is not configured; use the setup link below.'
            : 'Could not re-send the account setup email.',
        });
      } else {
        setInviteMessage({ type: 'error', text: data.error || 'Could not re-send the account setup email.' });
      }
    } catch (error) {
      console.error('Error resending invite:', error);
      setInviteMessage({ type: 'error', text: 'Could not re-send the account setup email.' });
    } finally {
      setResendingId(null);
    }
  }

  async function deleteVolunteer(id) {
    setDeletingId(id);
    setActionMessage('');
    
    try {
      const res = await fetch(`/api/volunteers/${id}`, {
        method: 'DELETE'
      });
      const data = await res.json();
      if (data.success) {
        setVolunteers(prev => prev.filter(v => v._id !== id));
        window.dispatchEvent(new Event('volunteers-changed'));
      } else {
        setActionMessage(data.error || 'Could not remove this volunteer.');
      }
    } catch (error) {
      console.error('Error deleting volunteer:', error);
      setActionMessage('Could not remove this volunteer.');
    } finally {
      setDeletingId(null);
    }
  }

  function openDeleteDialog(volunteer) {
    setDeleteTarget(volunteer);
  }

  async function copyInviteLink() {
    if (!inviteLink || typeof window === 'undefined') return;
    const url = inviteLink.startsWith('http') ? inviteLink : `${window.location.origin}${inviteLink}`;
    try {
      await navigator.clipboard.writeText(url);
      setInviteMessage({ type: 'success', text: 'Account setup link copied.' });
    } catch {
      setInviteMessage({ type: 'error', text: 'Could not copy the setup link. Select and copy it manually.' });
    }
  }

  const statusLabels = { all: 'All applications', pending: 'Pending', contacted: 'Contacted', approved: 'Approved', rejected: 'Rejected' };
  const statusClasses = {
    pending: 'bg-amber-100 text-amber-800',
    contacted: 'bg-sky-100 text-sky-800',
    approved: 'bg-emerald-100 text-emerald-800',
    rejected: 'bg-stone-100 text-stone-700',
  };
  const statusCounts = useMemo(() => {
    const counts = { all: volunteers.length, pending: 0, contacted: 0, approved: 0, rejected: 0 };
    volunteers.forEach((volunteer) => {
      if (counts[volunteer.status] !== undefined) counts[volunteer.status] += 1;
    });
    return counts;
  }, [volunteers]);
  const filteredVolunteers = useMemo(() => {
    const query = search.trim().toLowerCase();
    return volunteers.filter((volunteer) => {
      const matchesStatus = filter === 'all' || volunteer.status === filter;
      const searchable = [volunteer.name, volunteer.email, volunteer.phone, volunteer.location, volunteer.interest, volunteer.message]
        .flatMap((value) => Array.isArray(value) ? value : [value])
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(query));
      return matchesStatus && (!query || searchable);
    });
  }, [filter, search, volunteers]);
  const selectedVolunteer = activeVolunteer
    ? volunteers.find((volunteer) => volunteer._id === activeVolunteer._id) || activeVolunteer
    : null;

  if (loading) {
    return (
      <div className="space-y-5" aria-label="Loading volunteer applications">
        <div className="h-12 w-64 animate-pulse rounded-lg bg-primary/10" />
        <div className="h-16 animate-pulse rounded-xl bg-primary/5" />
        {[0, 1, 2].map((item) => <div key={item} className="h-40 animate-pulse rounded-xl bg-primary/5" />)}
      </div>
    );
  }

  const inviteUrl = inviteLink
    ? inviteLink.startsWith('http') ? inviteLink : typeof window !== 'undefined' ? `${window.location.origin}${inviteLink}` : inviteLink
    : '';
  const hasFilters = Boolean(search.trim() || filter !== 'all');

  return (
    <div className="space-y-6">
      <header className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-3xl font-black tracking-[-0.055em] text-primary sm:text-4xl">Volunteer applications</h1>
          <p className="mt-1 text-sm text-primary/55">Review applications and manage volunteer account access.</p>
        </div>
        <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm font-semibold text-amber-800">
          {statusCounts.pending} pending review
        </p>
      </header>

      {actionMessage && (
        <div role="alert" className="flex items-start justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          <span>{actionMessage}</span>
          <button type="button" onClick={() => setActionMessage('')} className="shrink-0 font-bold underline underline-offset-2">Dismiss</button>
        </div>
      )}

      {inviteMessage.text && (
        <section role={inviteMessage.type === 'error' ? 'alert' : 'status'} className={`rounded-xl border p-4 ${inviteMessage.type === 'error' ? 'border-red-200 bg-red-50 text-red-800' : 'border-emerald-200 bg-emerald-50 text-emerald-900'}`}>
          <div className="flex items-start justify-between gap-3">
            <p className="text-sm font-semibold">{inviteMessage.text}</p>
            <button type="button" onClick={() => { setInviteMessage({ type: '', text: '' }); setInviteLink(null); }} className="text-xs font-bold underline underline-offset-2">Dismiss</button>
          </div>
          {inviteLink && (
            <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center">
              <a href={inviteLink} target="_blank" rel="noreferrer" className="min-w-0 flex-1 break-all rounded-lg border border-primary/10 bg-white px-3 py-2 text-sm text-primary underline decoration-primary/30 underline-offset-2">
                {inviteUrl}
              </a>
              <button type="button" onClick={copyInviteLink} className="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-lg bg-primary px-3 text-sm font-bold text-white hover:bg-[#164a36]">
                <Copy className="h-4 w-4" /> Copy link
              </button>
            </div>
          )}
        </section>
      )}

      <section className="flex flex-col gap-3 rounded-xl border border-primary/10 bg-white p-4 sm:flex-row sm:p-5" aria-label="Search and filter volunteer applications">
        <label className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-primary/40" />
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search name, email, phone, or location"
            aria-label="Search volunteer applications"
            className="input input-bordered h-11 w-full rounded-lg bg-white pl-10 text-sm"
          />
        </label>
        <label className="sm:w-56">
          <span className="sr-only">Filter by application status</span>
          <select value={filter} onChange={(event) => setFilter(event.target.value)} className="select select-bordered h-11 w-full rounded-lg bg-white text-sm">
            {Object.entries(statusLabels).map(([status, label]) => (
              <option key={status} value={status}>{label} ({statusCounts[status]})</option>
            ))}
          </select>
        </label>
      </section>

      <div className="flex items-center justify-between gap-3">
        <h2 className="text-base font-extrabold text-primary">{statusLabels[filter]}</h2>
        <p className="text-sm text-primary/45" aria-live="polite">Showing {filteredVolunteers.length} of {volunteers.length}</p>
      </div>

      {filteredVolunteers.length === 0 ? (
        <div className="flex min-h-56 flex-col items-center justify-center rounded-xl border border-dashed border-primary/15 bg-white px-6 text-center">
          <UserRound className="h-8 w-8 text-primary/30" />
          <h2 className="mt-3 text-base font-bold text-primary">{hasFilters ? 'No matching applications' : 'No volunteer applications yet'}</h2>
          <p className="mt-1 text-sm text-primary/55">{hasFilters ? 'Try another search or status filter.' : 'New volunteer submissions will appear here.'}</p>
          {hasFilters && <button type="button" onClick={() => { setSearch(''); setFilter('all'); }} className="mt-4 text-sm font-bold text-primary underline underline-offset-4">Clear filters</button>}
        </div>
      ) : (
        <div className="space-y-3">
          {filteredVolunteers.map((volunteer) => {
            const interests = Array.isArray(volunteer.interest) ? volunteer.interest.join(', ') : volunteer.interest;
            const rowBusy = processingId === volunteer._id || invitingId === volunteer._id || resendingId === volunteer._id || deletingId === volunteer._id;

            return (
              <article key={volunteer._id} className={`rounded-xl border bg-white p-4 shadow-sm sm:p-5 ${volunteer.status === 'pending' ? 'border-l-4 border-l-amber-500 border-y-amber-100 border-r-amber-100' : 'border-primary/10'}`}>
                <button
                  type="button"
                  onClick={() => setActiveVolunteer(volunteer)}
                  aria-label={`Open application details for ${volunteer.name}`}
                  className="group block w-full rounded-lg text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                >
                  <span className="flex flex-wrap items-center justify-between gap-2">
                    <span className="flex flex-wrap items-center gap-2.5">
                      <span className="text-lg font-extrabold text-primary">{volunteer.name}</span>
                      <span className={`rounded-full px-2.5 py-1 text-[11px] font-extrabold uppercase tracking-wide ${statusClasses[volunteer.status] || 'bg-stone-100 text-stone-700'}`}>
                        {statusLabels[volunteer.status] || volunteer.status}
                      </span>
                    </span>
                    <span className="flex items-center gap-1.5 text-xs text-primary/45"><Clock3 className="h-3.5 w-3.5" />Applied {formatApplicationDate(volunteer.createdAt)}</span>
                  </span>

                  <span className="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-sm text-primary/65">
                    {volunteer.email && <span className="flex min-w-0 items-center gap-2 break-all"><Mail className="h-4 w-4 shrink-0 text-primary/40" />{volunteer.email}</span>}
                    {volunteer.phone && <span className="flex items-center gap-2"><Phone className="h-4 w-4 shrink-0 text-primary/40" />{volunteer.phone}</span>}
                    {volunteer.location && <span className="flex items-center gap-2"><MapPin className="h-4 w-4 shrink-0 text-primary/40" />{volunteer.location}</span>}
                  </span>

                  {interests && <span className="mt-3 flex items-start gap-2 text-sm text-primary/65"><Heart className="mt-0.5 h-4 w-4 shrink-0 text-secondary" />{interests}</span>}
                  {volunteer.message && <span className="mt-2 block truncate text-sm italic text-primary/55">&ldquo;{volunteer.message}&rdquo;</span>}
                  <span className="mt-3 inline-flex items-center gap-1.5 text-xs font-bold text-primary/50 transition-colors group-hover:text-primary">
                    View full application <ArrowUpRight className="h-3.5 w-3.5" />
                  </span>
                </button>

                <div className="mt-4 flex flex-wrap gap-2 border-t border-primary/10 pt-3">
                  {volunteer.status === 'pending' && (
                    <button type="button" onClick={() => updateStatus(volunteer._id, 'contacted')} disabled={rowBusy} className="inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-primary/15 px-3.5 text-sm font-semibold text-primary hover:bg-primary/5 disabled:opacity-50">
                      <Phone className="h-4 w-4" /> Mark contacted
                    </button>
                  )}
                  {(volunteer.status === 'pending' || volunteer.status === 'contacted') && (
                    <>
                      <button type="button" onClick={() => approveAndInvite(volunteer._id)} disabled={rowBusy} className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-emerald-700 px-3.5 text-sm font-bold text-white hover:bg-emerald-800 disabled:opacity-50">
                        {invitingId === volunteer._id ? <span className="loading loading-spinner loading-xs" /> : <Check className="h-4 w-4" />}
                        Approve &amp; invite
                      </button>
                      <button type="button" onClick={() => updateStatus(volunteer._id, 'rejected')} disabled={rowBusy} className="inline-flex h-10 items-center justify-center gap-2 rounded-lg px-3.5 text-sm font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50">
                        <X className="h-4 w-4" /> Reject
                      </button>
                    </>
                  )}
                  {volunteer.status === 'approved' && (
                    <button type="button" onClick={() => setResendTarget(volunteer)} disabled={rowBusy} className="inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-primary/15 px-3.5 text-sm font-semibold text-primary hover:bg-primary/5 disabled:opacity-50">
                      <Mail className="h-4 w-4" /> Resend setup email
                    </button>
                  )}
                  {['contacted', 'rejected', 'approved'].includes(volunteer.status) && (
                    <button type="button" onClick={() => openDeleteDialog(volunteer)} disabled={rowBusy} className="inline-flex h-10 items-center justify-center gap-2 rounded-lg px-3.5 text-sm font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50">
                      <Trash2 className="h-4 w-4" /> Remove
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      <dialog
        ref={detailDialogRef}
        aria-labelledby="volunteer-detail-title"
        onClose={() => setActiveVolunteer(null)}
        onClick={(event) => { if (event.target === event.currentTarget) event.currentTarget.close(); }}
        className="admin-volunteer-dialog max-h-[90dvh] w-[calc(100vw_-_1.5rem)] max-w-2xl overflow-hidden rounded-2xl border border-primary/10 bg-white p-0 text-primary shadow-2xl"
      >
        {selectedVolunteer && (
          <div className="flex max-h-[90dvh] flex-col">
            <header className="flex items-start justify-between gap-4 border-b border-primary/10 px-5 py-4 sm:px-6">
              <div className="min-w-0">
                <span className={`rounded-full px-2.5 py-1 text-[11px] font-extrabold uppercase tracking-wide ${statusClasses[selectedVolunteer.status] || 'bg-stone-100 text-stone-700'}`}>
                  {statusLabels[selectedVolunteer.status] || selectedVolunteer.status}
                </span>
                <h2 id="volunteer-detail-title" className="mt-2 text-xl font-black tracking-[-0.04em] sm:text-2xl">{selectedVolunteer.name}</h2>
                <p className="mt-1 flex items-center gap-1.5 text-xs text-primary/50"><Clock3 className="h-3.5 w-3.5" />Applied {formatApplicationDate(selectedVolunteer.createdAt)}</p>
              </div>
              <button type="button" autoFocus onClick={() => detailDialogRef.current?.close()} className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary/5 text-primary/65 hover:bg-primary/10 hover:text-primary" aria-label="Close application details">
                <X className="h-4 w-4" />
              </button>
            </header>

            <div className="overflow-y-auto px-5 py-5 sm:px-6">
              <h3 className="text-xs font-extrabold uppercase tracking-[0.12em] text-primary/45">Contact and interests</h3>
              <dl className="mt-3 grid gap-4 rounded-xl bg-primary/[0.035] p-4 sm:grid-cols-2">
                <div>
                  <dt className="text-xs font-semibold text-primary/45">Email</dt>
                  <dd className="mt-1 break-all text-sm font-medium text-primary">{selectedVolunteer.email || 'Not provided'}</dd>
                </div>
                <div>
                  <dt className="text-xs font-semibold text-primary/45">Phone</dt>
                  <dd className="mt-1 text-sm font-medium text-primary">{selectedVolunteer.phone || 'Not provided'}</dd>
                </div>
                <div>
                  <dt className="text-xs font-semibold text-primary/45">Location</dt>
                  <dd className="mt-1 flex items-start gap-2 text-sm font-medium text-primary"><MapPin className="mt-0.5 h-4 w-4 shrink-0 text-secondary" />{selectedVolunteer.location || 'Not provided'}</dd>
                </div>
                <div>
                  <dt className="text-xs font-semibold text-primary/45">Interests</dt>
                  <dd className="mt-1 flex items-start gap-2 text-sm font-medium text-primary"><Heart className="mt-0.5 h-4 w-4 shrink-0 text-secondary" />{Array.isArray(selectedVolunteer.interest) ? selectedVolunteer.interest.join(', ') : selectedVolunteer.interest || 'Not provided'}</dd>
                </div>
              </dl>

              {selectedVolunteer.message && (
                <section className="mt-6" aria-labelledby="volunteer-message-heading">
                  <h3 id="volunteer-message-heading" className="text-xs font-extrabold uppercase tracking-[0.12em] text-primary/45">Applicant message</h3>
                  <p className="mt-2 whitespace-pre-line break-words rounded-xl border border-primary/10 p-4 text-sm leading-relaxed text-primary/75">{selectedVolunteer.message}</p>
                </section>
              )}
            </div>

            <footer className="flex flex-wrap justify-end gap-2 border-t border-primary/10 px-5 py-4 sm:px-6">
              {selectedVolunteer.phone && <a href={`tel:${selectedVolunteer.phone}`} className="inline-flex h-10 items-center gap-2 rounded-lg bg-primary px-4 text-sm font-bold text-white hover:bg-[#164a36]"><Phone className="h-4 w-4" /> Call</a>}
              {selectedVolunteer.email && <a href={`mailto:${selectedVolunteer.email}`} className="inline-flex h-10 items-center gap-2 rounded-lg border border-primary/15 px-4 text-sm font-bold text-primary hover:bg-primary/5"><Mail className="h-4 w-4" /> Email</a>}
            </footer>
          </div>
        )}
      </dialog>

      <dialog
        ref={deleteDialogRef}
        aria-labelledby="delete-volunteer-title"
        onClose={() => setDeleteTarget(null)}
        onClick={(event) => { if (event.target === event.currentTarget) event.currentTarget.close(); }}
        className="admin-volunteer-dialog w-[calc(100vw_-_1.5rem)] max-w-md rounded-2xl border border-primary/10 bg-white p-0 text-primary shadow-2xl"
      >
        {deleteTarget && (
          <div>
            <div className="px-5 pb-4 pt-5 sm:px-6">
              <h2 id="delete-volunteer-title" className="text-xl font-black">Remove volunteer application?</h2>
              <p className="mt-3 text-sm leading-relaxed text-primary/65">This will permanently remove {deleteTarget.name}&rsquo;s volunteer application.</p>
            </div>
            <footer className="flex justify-end gap-2 border-t border-primary/10 bg-primary/[0.025] px-5 py-4 sm:px-6">
              <button type="button" onClick={() => deleteDialogRef.current?.close()} className="inline-flex h-10 items-center rounded-lg px-4 text-sm font-semibold text-primary/65 hover:bg-primary/5">Cancel</button>
              <button type="button" disabled={deletingId === deleteTarget._id} onClick={() => { const target = deleteTarget; setDeleteTarget(null); deleteVolunteer(target._id); }} className="inline-flex h-10 items-center gap-2 rounded-lg bg-red-700 px-4 text-sm font-bold text-white hover:bg-red-800 disabled:opacity-50">
                {deletingId === deleteTarget._id ? <span className="loading loading-spinner loading-xs" /> : <Trash2 className="h-4 w-4" />} Remove
              </button>
            </footer>
          </div>
        )}
      </dialog>

      <dialog
        ref={resendDialogRef}
        aria-labelledby="resend-volunteer-title"
        onClose={() => setResendTarget(null)}
        onClick={(event) => { if (event.target === event.currentTarget) event.currentTarget.close(); }}
        className="admin-volunteer-dialog w-[calc(100vw_-_1.5rem)] max-w-md rounded-2xl border border-primary/10 bg-white p-0 text-primary shadow-2xl"
      >
        {resendTarget && (
          <div>
            <div className="px-5 pb-4 pt-5 sm:px-6">
              <h2 id="resend-volunteer-title" className="text-xl font-black">Resend setup email?</h2>
              <p className="mt-3 text-sm leading-relaxed text-primary/65">A new set-password link will be emailed to {resendTarget.email}.</p>
              <p className="mt-3 rounded-lg bg-amber-50 p-3 text-xs font-semibold leading-relaxed text-amber-900">If this volunteer already set a password, using the new link will reset it.</p>
            </div>
            <footer className="flex justify-end gap-2 border-t border-primary/10 bg-primary/[0.025] px-5 py-4 sm:px-6">
              <button type="button" onClick={() => resendDialogRef.current?.close()} className="inline-flex h-10 items-center rounded-lg px-4 text-sm font-semibold text-primary/65 hover:bg-primary/5">Cancel</button>
              <button type="button" disabled={resendingId === resendTarget._id} onClick={() => { const target = resendTarget; setResendTarget(null); resendInvite(target._id); }} className="inline-flex h-10 items-center gap-2 rounded-lg bg-primary px-4 text-sm font-bold text-white hover:bg-[#164a36] disabled:opacity-50">
                {resendingId === resendTarget._id ? <span className="loading loading-spinner loading-xs" /> : <Mail className="h-4 w-4" />} Send setup email
              </button>
            </footer>
          </div>
        )}
      </dialog>
    </div>
  );
}
