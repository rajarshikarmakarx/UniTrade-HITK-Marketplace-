import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Eye, Shield, X } from 'lucide-react';
import {
  adminReinstateUser,
  adminRemoveListing,
  adminResolveReport,
  adminSuspendUser,
  adminViewReportedConversation,
  getAdminAuditLogs,
  getAdminListings,
  getAdminReports,
  getAdminStats,
  getAdminUsers,
} from '../../lib/marketplaceApi';
import { formatInr, formatRelativeTime } from '../../lib/format';
import type { Conversation, Message, Report } from '../../types/domain';

export function AdminPage() {
  const location = useLocation();
  const queryClient = useQueryClient();

  const activeSection = location.pathname.includes('/admin/listings')
    ? 'listings'
    : location.pathname.includes('/admin/users')
    ? 'users'
    : location.pathname.includes('/admin/reports')
    ? 'reports'
    : 'overview';

  const [listingQuery, setListingQuery] = useState('');
  const [userQuery, setUserQuery] = useState('');
  const [reportFilter, setReportFilter] = useState<'open' | 'resolved' | 'dismissed' | ''>('open');
  const [chatInspect, setChatInspect] = useState<{
    report: Report;
    conversation: Conversation;
    messages: Message[];
  } | null>(null);

  const { data: stats } = useQuery({
    queryKey: ['admin-stats'],
    queryFn: getAdminStats,
  });

  const { data: listings = [] } = useQuery({
    queryKey: ['admin-listings', listingQuery],
    queryFn: () => getAdminListings(listingQuery),
    enabled: activeSection === 'listings' || activeSection === 'overview',
  });

  const { data: users = [] } = useQuery({
    queryKey: ['admin-users', userQuery],
    queryFn: () => getAdminUsers(userQuery),
    enabled: activeSection === 'users',
  });

  const { data: reports = [] } = useQuery({
    queryKey: ['admin-reports', reportFilter],
    queryFn: () => getAdminReports(reportFilter),
    enabled: activeSection === 'reports' || activeSection === 'overview',
  });

  const { data: auditLogs = [] } = useQuery({
    queryKey: ['admin-audit-logs'],
    queryFn: getAdminAuditLogs,
    enabled: activeSection === 'overview',
  });

  const invalidateAll = () => {
    void queryClient.invalidateQueries({ queryKey: ['admin-stats'] });
    void queryClient.invalidateQueries({ queryKey: ['admin-listings'] });
    void queryClient.invalidateQueries({ queryKey: ['admin-users'] });
    void queryClient.invalidateQueries({ queryKey: ['admin-reports'] });
    void queryClient.invalidateQueries({ queryKey: ['admin-audit-logs'] });
    void queryClient.invalidateQueries({ queryKey: ['listings'] });
  };

  const removeMut = useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) =>
      adminRemoveListing(id, reason),
    onSuccess: invalidateAll,
  });

  const suspendMut = useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) =>
      adminSuspendUser(id, reason),
    onSuccess: invalidateAll,
  });

  const reinstateMut = useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) =>
      adminReinstateUser(id, reason),
    onSuccess: invalidateAll,
  });

  const resolveMut = useMutation({
    mutationFn: ({
      id,
      status,
      notes,
      action,
    }: {
      id: string;
      status: 'resolved' | 'dismissed';
      notes: string;
      action: 'none' | 'remove_listing' | 'suspend_user';
    }) => adminResolveReport(id, { status, resolution_notes: notes, action }),
    onSuccess: invalidateAll,
  });

  const inspectConversation = async (report: Report) => {
    const res = await adminViewReportedConversation(report.id);
    setChatInspect({ report, ...res });
    void queryClient.invalidateQueries({ queryKey: ['admin-audit-logs'] });
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 flex flex-col gap-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <span className="text-xs font-bold text-brand uppercase tracking-wider inline-flex items-center gap-1.5">
            <Shield className="w-3.5 h-3.5" aria-hidden="true" />
            Moderation &amp; Safety Console
          </span>
          <h1 className="text-[28px] font-bold text-ink tracking-tight mt-1">
            Campus Admin Dashboard
          </h1>
        </div>

        <nav aria-label="Admin sections" className="flex flex-wrap gap-2">
          {[
            { to: '/admin', label: 'Overview & Audit', key: 'overview' },
            { to: '/admin/reports', label: 'Reports Queue', key: 'reports' },
            { to: '/admin/listings', label: 'Listings', key: 'listings' },
            { to: '/admin/users', label: 'Users', key: 'users' },
          ].map((nav) => (
            <Link
              key={nav.key}
              to={nav.to}
              className={`px-4 py-2 rounded-full text-xs font-semibold transition-colors ${
                activeSection === nav.key
                  ? 'bg-brand text-white'
                  : 'bg-surface border border-border-subtle text-ink-body hover:border-brand/40'
              }`}
            >
              {nav.label}
            </Link>
          ))}
        </nav>
      </div>

      {/* Overview Stats Cards (ADM-1) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-5 rounded-card bg-surface border border-border-subtle shadow-card">
          <span className="text-xs font-medium text-ink-secondary">Total Users</span>
          <p className="text-2xl font-extrabold text-ink mt-1 tabular-nums">
            {stats?.total_users ?? '—'}
          </p>
        </div>
        <div className="p-5 rounded-card bg-surface border border-border-subtle shadow-card">
          <span className="text-xs font-medium text-ink-secondary">Active Listings</span>
          <p className="text-2xl font-extrabold text-status-available-text mt-1 tabular-nums">
            {stats?.active_listings ?? '—'}
          </p>
        </div>
        <div className="p-5 rounded-card bg-surface border border-border-subtle shadow-card">
          <span className="text-xs font-medium text-ink-secondary">Open Reports</span>
          <p className="text-2xl font-extrabold text-brand mt-1 tabular-nums">
            {stats?.open_reports ?? '—'}
          </p>
        </div>
        <div className="p-5 rounded-card bg-surface border border-border-subtle shadow-card">
          <span className="text-xs font-medium text-ink-secondary">Suspended Users</span>
          <p className="text-2xl font-extrabold text-status-sold-text mt-1 tabular-nums">
            {stats?.suspended_users ?? '—'}
          </p>
        </div>
      </div>

      {/* Reports Queue */}
      {(activeSection === 'reports' || activeSection === 'overview') && (
        <section className="p-6 rounded-panel bg-surface border border-border-subtle shadow-card flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-bold text-ink">Reports Queue</h2>
            <select
              aria-label="Filter reports by status"
              value={reportFilter}
              onChange={(e) =>
                setReportFilter(e.target.value as 'open' | 'resolved' | 'dismissed' | '')
              }
              className="h-9 rounded-control bg-surface border border-border-subtle px-3 text-xs font-medium text-ink focus:border-brand focus:outline-none"
            >
              <option value="open">Open</option>
              <option value="resolved">Resolved</option>
              <option value="dismissed">Dismissed</option>
              <option value="">All</option>
            </select>
          </div>

          {reports.length === 0 ? (
            <p className="text-sm text-ink-secondary">No reports matching this filter.</p>
          ) : (
            <div className="flex flex-col gap-3">
              {reports.map((rep) => (
                <div
                  key={rep.id}
                  className="p-4 rounded-card bg-surface-soft border border-border-subtle flex flex-col md:flex-row md:items-center justify-between gap-3"
                >
                  <div className="flex flex-col gap-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="px-2.5 py-0.5 rounded-full bg-brand-tint text-brand font-semibold uppercase text-[11px]">
                        {rep.target_type}
                      </span>
                      <span className="font-semibold text-status-sold-text">{rep.reason}</span>
                      <span className="text-ink-muted">
                        • {rep.status.toUpperCase()} • {formatRelativeTime(rep.created_at)}
                      </span>
                    </div>
                    <p className="text-sm text-ink">{rep.notes || 'No extra notes provided.'}</p>
                    <p className="text-xs text-ink-secondary">
                      Reporter: {rep.reporter?.full_name || rep.reporter_id} • Target ID:{' '}
                      <span className="font-mono">{rep.target_id}</span>
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {rep.target_type === 'conversation' && (
                      <button
                        type="button"
                        onClick={() => void inspectConversation(rep)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-control bg-surface border border-border-subtle text-xs font-medium text-ink-body hover:border-brand/40"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>View Chat</span>
                      </button>
                    )}

                    {rep.status === 'open' && (
                      <>
                        {rep.target_type === 'listing' && (
                          <button
                            type="button"
                            onClick={() => {
                              const notes = window.prompt('Resolution notes (reason for removal):');
                              if (notes) {
                                resolveMut.mutate({
                                  id: rep.id,
                                  status: 'resolved',
                                  notes,
                                  action: 'remove_listing',
                                });
                              }
                            }}
                            className="px-3 py-1.5 rounded-control bg-status-sold-bg text-status-sold-text text-xs font-semibold hover:opacity-85"
                          >
                            Remove Listing
                          </button>
                        )}
                        {rep.target_type === 'user' && (
                          <button
                            type="button"
                            onClick={() => {
                              const notes = window.prompt('Suspension reason:');
                              if (notes) {
                                resolveMut.mutate({
                                  id: rep.id,
                                  status: 'resolved',
                                  notes,
                                  action: 'suspend_user',
                                });
                              }
                            }}
                            className="px-3 py-1.5 rounded-control bg-status-sold-bg text-status-sold-text text-xs font-semibold hover:opacity-85"
                          >
                            Suspend User
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            const notes = window.prompt('Resolution notes:', 'Action taken') || '';
                            resolveMut.mutate({
                              id: rep.id,
                              status: 'resolved',
                              notes,
                              action: 'none',
                            });
                          }}
                          className="px-3 py-1.5 rounded-control bg-brand hover:bg-brand-hover text-white text-xs font-semibold"
                        >
                          Resolve
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            resolveMut.mutate({
                              id: rep.id,
                              status: 'dismissed',
                              notes: 'No policy violation found',
                              action: 'none',
                            })
                          }
                          className="px-3 py-1.5 rounded-control bg-surface border border-border-subtle text-xs font-medium text-ink-body hover:border-brand/40"
                        >
                          Dismiss
                        </button>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Listings Management */}
      {activeSection === 'listings' && (
        <section className="p-6 rounded-panel bg-surface border border-border-subtle shadow-card flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-bold text-ink">All Listings</h2>
            <input
              type="search"
              value={listingQuery}
              onChange={(e) => setListingQuery(e.target.value)}
              placeholder="Search listing title..."
              className="h-9 rounded-control bg-surface border border-border-subtle px-3 text-sm text-ink placeholder:text-ink-muted focus:border-brand focus:outline-none"
            />
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-border-subtle text-xs font-semibold text-ink-secondary uppercase">
                  <th className="py-2.5 px-3">Title</th>
                  <th className="py-2.5 px-3">Price</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 px-3">Moderation</th>
                  <th className="py-2.5 px-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle">
                {listings.map((item) => (
                  <tr key={item.id}>
                    <td className="py-3 px-3 font-medium">
                      <Link to={`/listings/${item.id}`} className="text-ink hover:text-brand">
                        {item.title}
                      </Link>
                    </td>
                    <td className="py-3 px-3 font-bold text-brand tabular-nums">
                      {formatInr(item.price_inr)}
                    </td>
                    <td className="py-3 px-3 text-xs">
                      <span
                        className={`px-2 py-0.5 rounded-full font-semibold ${
                          item.status === 'available'
                            ? 'bg-status-available-bg text-status-available-text'
                            : 'bg-status-sold-bg text-status-sold-text'
                        }`}
                      >
                        {item.status}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-xs text-ink-secondary">
                      {item.moderation_status || 'visible'}
                    </td>
                    <td className="py-3 px-3 text-right">
                      {item.moderation_status !== 'removed' && (
                        <button
                          type="button"
                          onClick={() => {
                            const reason = window.prompt('Reason for removing listing:');
                            if (reason && reason.trim().length >= 3) {
                              removeMut.mutate({ id: item.id, reason: reason.trim() });
                            }
                          }}
                          className="px-3 py-1 rounded-control bg-status-sold-bg text-status-sold-text text-xs font-semibold"
                        >
                          Remove
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Users Management */}
      {activeSection === 'users' && (
        <section className="p-6 rounded-panel bg-surface border border-border-subtle shadow-card flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-bold text-ink">Student Accounts</h2>
            <input
              type="search"
              value={userQuery}
              onChange={(e) => setUserQuery(e.target.value)}
              placeholder="Search student name..."
              className="h-9 rounded-control bg-surface border border-border-subtle px-3 text-sm text-ink placeholder:text-ink-muted focus:border-brand focus:outline-none"
            />
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-border-subtle text-xs font-semibold text-ink-secondary uppercase">
                  <th className="py-2.5 px-3">Name</th>
                  <th className="py-2.5 px-3">Department &amp; Year</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 px-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle">
                {users.map((u) => (
                  <tr key={u.id}>
                    <td className="py-3 px-3 font-semibold text-ink">
                      {u.full_name} {u.is_admin ? '(Admin)' : ''}
                    </td>
                    <td className="py-3 px-3 text-xs text-ink-secondary">
                      {u.academic_year} • {u.department}
                    </td>
                    <td className="py-3 px-3 text-xs">
                      <span
                        className={`px-2 py-0.5 rounded-full font-semibold ${
                          u.status === 'active'
                            ? 'bg-status-available-bg text-status-available-text'
                            : 'bg-status-sold-bg text-status-sold-text'
                        }`}
                      >
                        {u.status.toUpperCase()}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-right">
                      {u.status === 'active' ? (
                        <button
                          type="button"
                          onClick={() => {
                            const reason = window.prompt('Reason for suspension:');
                            if (reason && reason.trim().length >= 3) {
                              suspendMut.mutate({ id: u.id, reason: reason.trim() });
                            }
                          }}
                          className="px-3 py-1 rounded-control bg-status-sold-bg text-status-sold-text text-xs font-semibold"
                        >
                          Suspend
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            const reason = window.prompt('Reason for reinstatement:', 'Appeal approved');
                            if (reason && reason.trim().length >= 3) {
                              reinstateMut.mutate({ id: u.id, reason: reason.trim() });
                            }
                          }}
                          className="px-3 py-1 rounded-control bg-brand-tint text-brand text-xs font-semibold"
                        >
                          Reinstate
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Immutable Audit Log */}
      {activeSection === 'overview' && (
        <section className="p-6 rounded-panel bg-surface border border-border-subtle shadow-card flex flex-col gap-3">
          <h2 className="text-lg font-bold text-ink">Immutable Admin Audit Log</h2>
          {auditLogs.length === 0 ? (
            <p className="text-sm text-ink-secondary">No moderation actions recorded yet.</p>
          ) : (
            <div className="divide-y divide-border-subtle">
              {auditLogs.slice(0, 20).map((log) => (
                <div
                  key={log.id}
                  className="py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
                >
                  <div>
                    <span className="font-mono font-semibold text-brand mr-2">{log.action}</span>
                    <span className="text-ink">
                      {log.target_type}:{log.target_id}
                    </span>
                    {log.reason && <span className="text-ink-secondary ml-2">— {log.reason}</span>}
                  </div>
                  <span className="text-ink-muted">{formatRelativeTime(log.created_at)}</span>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Audit-Logged Reported Chat Modal (ADM-8) */}
      {chatInspect && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-ink/40 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="w-full max-w-lg rounded-panel bg-surface border border-border-subtle shadow-card-hover p-6 flex flex-col gap-4 max-h-[80vh]">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-lg font-bold text-ink">Reported Conversation Transcript</h3>
                <p className="text-xs font-medium text-brand mt-0.5">
                  Access audit-logged for Report #{chatInspect.report.id}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setChatInspect(null)}
                aria-label="Close transcript"
                className="w-8 h-8 rounded-full bg-surface-muted text-ink-body hover:bg-brand-tint flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto flex flex-col gap-2.5 p-3.5 rounded-card bg-surface-soft border border-border-subtle">
              {chatInspect.messages.length === 0 ? (
                <p className="text-xs text-ink-secondary">No messages in thread.</p>
              ) : (
                chatInspect.messages.map((m) => (
                  <div
                    key={m.id}
                    className="p-3 rounded-control bg-surface border border-border-subtle text-xs"
                  >
                    <span className="font-semibold text-brand block">
                      Sender: {m.sender_id} • {formatRelativeTime(m.created_at)}
                    </span>
                    <p className="text-ink mt-1">{m.body}</p>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
