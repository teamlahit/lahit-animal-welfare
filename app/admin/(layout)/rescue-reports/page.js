'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowUpRight, Clock3, Eye, Mail, MapPin, Phone, Search, Siren, Trash2, UserRound, X } from 'lucide-react';
import Image from 'next/image';

const statuses = ['active', 'all', 'new', 'reviewing', 'dispatched', 'resolved', 'dismissed', 'duplicate'];

const statusLabels = {
  active: 'Active reports',
  all: 'All reports',
  new: 'New',
  reviewing: 'Reviewing',
  dispatched: 'Dispatched (existing)',
  resolved: 'Resolved',
  dismissed: 'Dismissed',
  duplicate: 'Duplicate',
};

const statusTransitions = {
  new: ['reviewing', 'resolved', 'dismissed', 'duplicate'],
  reviewing: ['resolved', 'dismissed', 'duplicate'],
  dispatched: ['resolved', 'dismissed', 'duplicate'],
  resolved: [],
  dismissed: [],
  duplicate: [],
};

const activeStatuses = ['new', 'reviewing', 'dispatched'];
const statusPriority = { new: 0, reviewing: 1, dispatched: 2, resolved: 3, dismissed: 4, duplicate: 5 };

function formatDateTime(value) {
  return new Intl.DateTimeFormat('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(new Date(value));
}

export default function RescueReportsPage() {
  const [reports, setReports] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('active');
  const [search, setSearch] = useState('');
  const [processing, setProcessing] = useState(null);
  const [error, setError] = useState('');
  const [activeReport, setActiveReport] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const detailDialogRef = useRef(null);
  const deleteDialogRef = useRef(null);

  useEffect(() => {
    fetch('/api/rescue-reports', { cache: 'no-store' })
      .then((res) => res.json())
      .then((data) => data.success ? setReports(data.data) : setError(data.error || 'Could not load reports'))
      .catch(() => setError('Could not load reports'))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    const dialog = detailDialogRef.current;
    if (!dialog) return;
    if (activeReport && !dialog.open) dialog.showModal();
    if (!activeReport && dialog.open) dialog.close();
  }, [activeReport]);

  useEffect(() => {
    const dialog = deleteDialogRef.current;
    if (!dialog) return;
    if (deleteTarget && !dialog.open) dialog.showModal();
    if (!deleteTarget && dialog.open) dialog.close();
  }, [deleteTarget]);

  const statusCounts = useMemo(() => {
    const counts = {
      active: reports.filter((report) => activeStatuses.includes(report.status)).length,
      all: reports.length,
    };
    statuses.slice(2).forEach((status) => {
      counts[status] = reports.filter((report) => report.status === status).length;
    });
    return counts;
  }, [reports]);

  const openCount = statusCounts.active;
  const selectedReport = activeReport
    ? reports.find((report) => report._id === activeReport._id) || activeReport
    : null;

  const visibleReports = useMemo(() => {
    const query = search.trim().toLocaleLowerCase();
    return reports
      .filter((report) => filter === 'all'
        || (filter === 'active' ? activeStatuses.includes(report.status) : report.status === filter))
      .filter((report) => {
        if (!query) return true;
        return [report.reporterName, report.phone, report.reporterEmail, report.animalType, report.location, report.description]
          .filter(Boolean)
          .some((value) => String(value).toLocaleLowerCase().includes(query));
      })
      .sort((a, b) => {
        if (filter === 'all' || filter === 'active') {
          const priorityDifference = (statusPriority[a.status] ?? 99) - (statusPriority[b.status] ?? 99);
          if (priorityDifference !== 0) return priorityDifference;
        }
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      });
  }, [filter, reports, search]);

  async function updateStatus(id, status) {
    setProcessing(id);
    setError('');
    try {
      const response = await fetch(`/api/rescue-reports/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status }),
      });
      const data = await response.json();
      if (data.success) {
        setReports((current) => current.map((report) => report._id === id ? data.data : report));
        window.dispatchEvent(new Event('rescue-reports-changed'));
      } else setError(data.error || 'Could not update report');
    } catch {
      setError('Could not update report');
    } finally {
      setProcessing(null);
    }
  }

  async function deleteReport(id) {
    setProcessing(id);
    setError('');
    try {
      const response = await fetch(`/api/rescue-reports/${id}`, { method: 'DELETE' });
      const data = await response.json();
      if (data.success) {
        setReports((current) => current.filter((report) => report._id !== id));
        setActiveReport((current) => current?._id === id ? null : current);
        setDeleteTarget(null);
        window.dispatchEvent(new Event('rescue-reports-changed'));
      } else setError(data.error || 'Could not delete report');
    } catch {
      setError('Could not delete report');
    } finally {
      setProcessing(null);
    }
  }

  if (loading) {
    return <div className="admin-empty min-h-28 rounded-xl"><Siren className="h-5 w-5 animate-pulse" /><p>Loading rescue reports…</p></div>;
  }

  return (
    <div className="space-y-5">
      <section className="admin-page-heading !mb-0">
        <div>
          <span className="admin-eyebrow">Emergency response</span>
          <h2>Rescue inbox</h2>
          <p>Work active cases through review to resolution. Mark repeat reports as duplicate to move them out of the active queue without deleting them.</p>
        </div>
        <p className="text-sm font-semibold text-primary/55">
          {reports.length} reports <span className="mx-1 text-primary/25">·</span>
          <span className={openCount > 0 ? 'text-primary' : ''}>{openCount} open</span>
          {statusCounts.new > 0 && <><span className="mx-1 text-primary/25">·</span><span className="font-extrabold text-red-700">{statusCounts.new} new</span></>}
        </p>
      </section>

      {error && <div className="alert alert-error rounded-xl" role="alert"><span>{error}</span></div>}

      <section className="flex flex-col gap-3 rounded-xl border border-primary/10 bg-[#f8f6f0] p-3 sm:flex-row sm:p-4" aria-label="Search and filter rescue reports">
        <label className="relative block min-w-0 flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-primary/40" />
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search reporter, phone, or location"
            className="input input-bordered h-11 w-full rounded-lg bg-white pl-10 pr-4 text-sm"
            aria-label="Search rescue reports"
          />
        </label>
        <label className="block sm:w-52">
          <span className="sr-only">Filter by status</span>
          <select value={filter} onChange={(event) => setFilter(event.target.value)} className="select select-bordered h-11 w-full rounded-lg bg-white text-sm">
            {statuses.map((status) => (
              <option key={status} value={status}>{statusLabels[status]} ({statusCounts[status]})</option>
            ))}
          </select>
        </label>
      </section>

      <div className="flex items-center justify-between gap-3">
        <h3 className="text-base font-extrabold text-primary">
          {filter === 'all' ? 'Reports' : filter === 'active' ? 'Active rescue cases' : `${statusLabels[filter]} reports`}
        </h3>
        <p className="text-xs font-semibold text-primary/45">{visibleReports.length} shown</p>
      </div>

      {visibleReports.length === 0 ? (
        <div className="admin-empty min-h-48 rounded-xl bg-white/60">
          <Siren className="h-6 w-6" />
          <p>{reports.length === 0 ? 'No rescue reports yet.' : 'No matching reports.'}</p>
          {(search || filter !== 'active') && reports.length > 0 && (
            <button type="button" onClick={() => { setFilter('active'); setSearch(''); }} className="text-sm font-bold text-primary underline underline-offset-4">Clear search and filter</button>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {visibleReports.map((report) => {
            const nextStatuses = statusTransitions[report.status] || [];
            const isProcessing = processing === report._id;
            return (
              <article key={report._id} className={`rounded-xl border bg-white p-4 shadow-sm sm:p-5 ${report.status === 'new' ? 'border-l-4 border-l-red-600 border-y-red-200 border-r-red-200' : 'border-primary/10'}`}>
                <button
                  type="button"
                  onClick={() => setActiveReport(report)}
                  aria-label={`Open full ${report.animalType} rescue request from ${report.reporterName}`}
                  className="group block w-full rounded-lg text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                >
                  <span className="flex flex-wrap items-center justify-between gap-2">
                    <span className="flex items-center gap-2.5">
                      <span className={`admin-status admin-status-${report.status}`}>{statusLabels[report.status] || report.status}</span>
                      <span className="font-bold text-primary">{report.animalType} rescue</span>
                    </span>
                    <span className="flex items-center gap-1.5 text-xs text-primary/45" title={new Date(report.createdAt).toLocaleString()}>
                      <Clock3 className="h-3.5 w-3.5" /> {formatDateTime(report.createdAt)}
                    </span>
                  </span>

                  <span className="mt-3 grid gap-4 sm:grid-cols-[minmax(0,1fr)_120px] sm:items-start">
                    <span className="min-w-0">
                      <span className="block whitespace-pre-line break-words text-sm leading-relaxed text-primary/75">{report.description}</span>
                      <span className="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-sm text-primary/60">
                        <span className="flex items-start gap-2"><MapPin className="mt-0.5 h-4 w-4 shrink-0 text-secondary" />{report.location}</span>
                        <span className="flex items-start gap-2"><UserRound className="mt-0.5 h-4 w-4 shrink-0 text-secondary" />{report.reporterName}</span>
                        <span className="flex items-start gap-2"><Phone className="mt-0.5 h-4 w-4 shrink-0 text-secondary" />{report.phone}</span>
                      </span>
                    </span>
                    {report.image && (
                      <span className="block overflow-hidden rounded-lg border border-primary/10 bg-primary/5">
                        <Image src={report.image} alt={`${report.animalType} rescue report`} width={640} height={360} unoptimized className="h-24 w-full object-cover" />
                      </span>
                    )}
                  </span>

                  <span className="mt-3 inline-flex items-center gap-1.5 text-xs font-bold text-primary/55 transition-colors group-hover:text-primary">
                    <Eye className="h-3.5 w-3.5" /> View full request <ArrowUpRight className="h-3.5 w-3.5" />
                  </span>
                </button>

                <div className="mt-4 flex flex-col gap-2 border-t border-primary/10 pt-3 sm:flex-row sm:items-center">
                  <a href={`tel:${report.phone}`} className="btn btn-sm h-10 min-h-10 rounded-lg bg-primary px-4 text-sm font-bold text-white hover:bg-[#164a36]">
                    <Phone className="h-4 w-4" /> Call reporter
                  </a>
                  <label className="flex min-w-0 items-center gap-2 sm:ml-auto">
                    <span className="sr-only">Update report status</span>
                    <select
                      value=""
                      disabled={isProcessing || nextStatuses.length === 0}
                      onChange={(event) => updateStatus(report._id, event.target.value)}
                      className="select select-bordered select-sm h-10 min-h-10 w-full rounded-lg bg-white text-sm sm:w-48"
                      aria-label={`Update status for ${report.animalType} report from ${report.reporterName}`}
                    >
                      <option value="" disabled>{isProcessing ? 'Saving…' : nextStatuses.length ? 'Move to…' : 'Case closed'}</option>
                      {nextStatuses.map((status) => <option key={status} value={status}>{status === 'duplicate' ? 'Mark as duplicate' : statusLabels[status]}</option>)}
                    </select>
                  </label>
                  <button
                    type="button"
                    onClick={() => { setError(''); setDeleteTarget(report); }}
                    disabled={isProcessing}
                    className="inline-flex h-10 items-center justify-center gap-1.5 rounded-lg px-3 text-xs font-bold text-red-700 hover:bg-red-50 disabled:opacity-50"
                    aria-label={`Delete ${report.animalType} rescue report from ${report.reporterName}`}
                  >
                    <Trash2 className="h-4 w-4" /> Delete
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      <dialog
        ref={detailDialogRef}
        aria-labelledby="rescue-detail-title"
        onClose={() => setActiveReport(null)}
        onClick={(event) => { if (event.target === event.currentTarget) event.currentTarget.close(); }}
        className="rescue-detail-dialog max-h-[90dvh] w-[calc(100%-1.5rem)] max-w-2xl overflow-hidden rounded-2xl border border-primary/10 bg-white p-0 text-primary shadow-2xl"
      >
        {selectedReport && (
          <div className="flex max-h-[90dvh] flex-col">
            <header className="flex items-start justify-between gap-4 border-b border-primary/10 px-5 py-4 sm:px-6">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className={`admin-status admin-status-${selectedReport.status}`}>{statusLabels[selectedReport.status] || selectedReport.status}</span>
                  {selectedReport.status === 'new' && <span className="text-xs font-bold text-red-700">Needs review</span>}
                </div>
                <h2 id="rescue-detail-title" className="mt-2 text-xl font-black tracking-[-0.04em] sm:text-2xl">{selectedReport.animalType} rescue request</h2>
                <p className="mt-1 flex items-center gap-1.5 text-xs text-primary/50"><Clock3 className="h-3.5 w-3.5" />Received {formatDateTime(selectedReport.createdAt)}</p>
              </div>
              <button type="button" autoFocus onClick={() => detailDialogRef.current?.close()} className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary/5 text-primary/65 transition-colors hover:bg-primary/10 hover:text-primary" aria-label="Close rescue request details">
                <X className="h-4 w-4" />
              </button>
            </header>

            <div className="overflow-y-auto px-5 py-5 sm:px-6">
              {selectedReport.image && (
                <a href={selectedReport.image} target="_blank" rel="noreferrer" className="mb-5 block overflow-hidden rounded-xl border border-primary/10 bg-primary/5" aria-label="Open original rescue photo in a new tab">
                  <Image src={selectedReport.image} alt={`${selectedReport.animalType} rescue request`} width={1200} height={800} unoptimized className="max-h-[50vh] w-full object-contain" />
                  <span className="flex items-center justify-end gap-1 border-t border-primary/10 px-3 py-2 text-xs font-semibold text-primary/50">Open original photo <ArrowUpRight className="h-3.5 w-3.5" /></span>
                </a>
              )}

              <section aria-labelledby="rescue-description-heading">
                <h3 id="rescue-description-heading" className="text-xs font-extrabold uppercase tracking-[0.12em] text-primary/45">What happened</h3>
                <p className="mt-2 whitespace-pre-line break-words text-sm leading-relaxed text-primary/80">{selectedReport.description}</p>
              </section>

              <section className="mt-6" aria-labelledby="rescue-contact-heading">
                <h3 id="rescue-contact-heading" className="text-xs font-extrabold uppercase tracking-[0.12em] text-primary/45">Location and contact</h3>
                <dl className="mt-3 grid gap-x-6 gap-y-4 rounded-xl bg-primary/[0.035] p-4 sm:grid-cols-2">
                  <div>
                    <dt className="text-xs font-semibold text-primary/45">Location</dt>
                    <dd className="mt-1 flex items-start gap-2 break-words text-sm font-medium text-primary"><MapPin className="mt-0.5 h-4 w-4 shrink-0 text-secondary" />{selectedReport.location}</dd>
                  </div>
                  <div>
                    <dt className="text-xs font-semibold text-primary/45">Reported by</dt>
                    <dd className="mt-1 flex items-start gap-2 break-words text-sm font-medium text-primary"><UserRound className="mt-0.5 h-4 w-4 shrink-0 text-secondary" />{selectedReport.reporterName}</dd>
                  </div>
                  <div>
                    <dt className="text-xs font-semibold text-primary/45">Phone</dt>
                    <dd className="mt-1"><a href={`tel:${selectedReport.phone}`} className="inline-flex items-start gap-2 break-words text-sm font-semibold text-primary hover:underline"><Phone className="mt-0.5 h-4 w-4 shrink-0 text-secondary" />{selectedReport.phone}</a></dd>
                  </div>
                  {selectedReport.reporterEmail && (
                    <div>
                      <dt className="text-xs font-semibold text-primary/45">Email</dt>
                      <dd className="mt-1"><a href={`mailto:${selectedReport.reporterEmail}`} className="inline-flex items-start gap-2 break-all text-sm font-semibold text-primary hover:underline"><Mail className="mt-0.5 h-4 w-4 shrink-0 text-secondary" />{selectedReport.reporterEmail}</a></dd>
                    </div>
                  )}
                  {selectedReport.updatedAt && new Date(selectedReport.updatedAt).getTime() !== new Date(selectedReport.createdAt).getTime() && (
                    <div className="sm:col-span-2">
                      <dt className="text-xs font-semibold text-primary/45">Last updated</dt>
                      <dd className="mt-1 text-sm font-medium text-primary">{formatDateTime(selectedReport.updatedAt)}</dd>
                    </div>
                  )}
                </dl>
              </section>
            </div>

            <footer className="flex flex-wrap justify-end gap-2 border-t border-primary/10 px-5 py-4 sm:px-6">
              <a href={`tel:${selectedReport.phone}`} className="btn btn-sm h-10 min-h-10 rounded-lg bg-primary px-4 text-sm font-bold text-white hover:bg-[#164a36]"><Phone className="h-4 w-4" /> Call reporter</a>
              {selectedReport.reporterEmail && <a href={`mailto:${selectedReport.reporterEmail}`} className="btn btn-sm h-10 min-h-10 rounded-lg border border-primary/15 bg-white px-4 text-sm font-bold text-primary hover:bg-primary/5"><Mail className="h-4 w-4" /> Email reporter</a>}
            </footer>
          </div>
        )}
      </dialog>

      <dialog
        ref={deleteDialogRef}
        aria-labelledby="delete-rescue-report-title"
        aria-describedby="delete-rescue-report-description"
        onClose={() => setDeleteTarget(null)}
        onClick={(event) => { if (event.target === event.currentTarget) event.currentTarget.close(); }}
        className="rescue-delete-dialog w-[calc(100%-1.5rem)] max-w-md overflow-hidden rounded-2xl border border-primary/10 bg-white p-0 text-primary shadow-2xl"
      >
        {deleteTarget && (
          <div>
            <div className="px-5 pb-4 pt-5 sm:px-6">
              <span className="text-xs font-extrabold uppercase tracking-[0.12em] text-red-700">Permanent action</span>
              <h2 id="delete-rescue-report-title" className="mt-2 text-xl font-black tracking-[-0.03em]">Delete this rescue report?</h2>
              <p id="delete-rescue-report-description" className="mt-3 break-words text-sm leading-relaxed text-primary/65">This will permanently remove the {deleteTarget.animalType.toLowerCase()} report from {deleteTarget.location}. This cannot be undone.</p>
              {error && <p role="alert" className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm font-semibold text-red-800">{error}</p>}
            </div>
            <footer className="flex justify-end gap-2 border-t border-primary/10 bg-primary/[0.025] px-5 py-4 sm:px-6">
              <button type="button" autoFocus onClick={() => deleteDialogRef.current?.close()} className="inline-flex h-10 items-center rounded-lg px-4 text-sm font-semibold text-primary/65 hover:bg-primary/5">Cancel</button>
              <button type="button" disabled={processing === deleteTarget._id} onClick={() => deleteReport(deleteTarget._id)} className="inline-flex h-10 items-center gap-2 rounded-lg bg-red-700 px-4 text-sm font-bold text-white hover:bg-red-800 disabled:cursor-wait disabled:opacity-60">
                <Trash2 className="h-4 w-4" /> {processing === deleteTarget._id ? 'Deleting…' : 'Delete report'}
              </button>
            </footer>
          </div>
        )}
      </dialog>
    </div>
  );
}
