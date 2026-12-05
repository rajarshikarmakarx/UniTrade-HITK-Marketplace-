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
    <div className="max-w-6xl mx-auto px-gutter-md sm:px-gutter-lg py-8 flex flex-col gap-gutter-lg">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <span className="font-mono text-xs text-dark-primary flex items-center gap-1.5">
            <Shield className="w-3.5 h-3.5" aria-hidden="true" />
            MODERATION & SAFETY CONSOLE
          </span>
          <h1 className="font-headline text-3xl font-semibold text-dark-on-surface">
            Campus Admin Dashboard
          </h1>
        </div>

        <nav aria-label="Admin sections" className="flex flex-wrap gap-1.5">
          {[
            { to: '/admin', label: 'Overview & Audit', key: 'overview' },
            { to: '/admin/reports', label: 'Reports Queue', key: 'reports' },
            { to: '/admin/listings', label: 'Listings', key: 'listings' },
            { to: '/admin/users', label: 'Users', key: 'users' },
          ].map((nav) => (
            <Link
              key={nav.key}
              to={nav.to}
              className={`px-3.5 py-2 rounded text-xs font-mono ${
                activeSection === nav.key
                  ? 'bg-dark-inverse-surface text-dark-inverse-on-surface font-semibold'
                  : 'bg-dark-surface-container-low border border-dark-outline-variant text-dark-on-surface-variant hover:text-dark-on-surface'
              }`}
            >
              {nav.label}
            </Link>
          ))}
        </nav>
      </div>

      {/* Overview Stats Cards (ADM-1) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-gutter-md">
        <div className="p-4 rounded-lg bg-dark-surface-container-low border border-dark-outline-variant">
          <span className="font-mono text-xs text-dark-on-surface-variant">TOTAL USERS</span>
          <p className="font-headline text-2xl font-bold mt-1 tabular-nums">
            {stats?.total_users ?? '—'}
          </p>
        </div>
        <div className="p-4 rounded-lg bg-dark-surface-container-low border border-dark-outline-variant">
          <span className="font-mono text-xs text-dark-on-surface-variant">ACTIVE LISTINGS</span>
          <p className="font-headline text-2xl font-bold text-success mt-1 tabular-nums">
            {stats?.active_listings ?? '—'}
          </p>
        </div>
        <div className="p-4 rounded-lg bg-dark-surface-container-low border border-dark-outline-variant">
          <span className="font-mono text-xs text-dark-on-surface-variant">OPEN REPORTS</span>
          <p className="font-headline text-2xl font-bold text-warning mt-1 tabular-nums">
            {stats?.open_reports ?? '—'}
          </p>
        </div>
        <div className="p-4 rounded-lg bg-dark-surface-container-low border border-dark-outline-variant">
          <span className="font-mono text-xs text-dark-on-surface-variant">SUSPENDED USERS</span>
          <p className="font-headline text-2xl font-bold text-dark-error mt-1 tabular-nums">
            {stats?.suspended_users ?? '—'}
          </p>
        </div>
      </div>

      {/* Reports Queue */}
      {(activeSection === 'reports' || activeSection === 'overview') && (
        <section className="p-gutter-lg rounded-lg bg-dark-surface-container-low border border-dark-outline-variant flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-title text-lg font-semibold">Reports Queue</h2>
            <select
              aria-label="Filter reports by status"
              value={reportFilter}
              onChange={(e) =>
                setReportFilter(e.target.value as 'open' | 'resolved' | 'dismissed' | '')
              }
              className="rounded bg-dark-surface-container border border-dark-outline-variant px-3 py-1.5 text-xs font-mono"
            >
              <option value="open">Open</option>
              <option value="resolved">Resolved</option>
              <option value="dismissed">Dismissed</option>
              <option value="">All</option>
            </select>
          </div>

          {reports.length === 0 ? (
            <p className="text-sm text-dark-on-surface-variant">No reports matching this filter.</p>
          ) : (
            <div className="flex flex-col gap-3">
              {reports.map((rep) => (
                <div
                  key={rep.id}
                  className="p-4 rounded bg-dark-surface-container border border-dark-outline-variant flex flex-col md:flex-row md:items-center justify-between gap-3"
                >
                  <div className="flex flex-col gap-1">
                    <div className="flex flex-wrap items-center gap-2 font-mono text-xs">
                      <span className="px-2 py-0.5 rounded bg-dark-surface-container-high text-dark-primary uppercase">
                        {rep.target_type}
                      </span>
                      <span className="text-warning">{rep.reason}</span>
                      <span className="text-dark-on-surface-variant">
                        • {rep.status.toUpperCase()} • {formatRelativeTime(rep.created_at)}
                      </span>
                    </div>
                    <p className="text-sm text-dark-on-surface">
                      {rep.notes || 'No extra notes provided.'}
                    </p>
                    <p className="font-mono text-xs text-dark-on-surface-variant">
                      Reporter: {rep.reporter?.full_name || rep.reporter_id} • Target ID:{' '}
                      {rep.target_id}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {rep.target_type === 'conversation' && (
                      <button
                        type="button"
                        onClick={() => void inspectConversation(rep)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded bg-dark-surface-container-high border border-dark-outline-variant text-xs"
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
                            className="px-3 py-1.5 rounded bg-dark-error-container text-dark-on-error-container text-xs font-medium"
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
                            className="px-3 py-1.5 rounded bg-dark-error-container text-dark-on-error-container text-xs font-medium"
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
                          className="px-3 py-1.5 rounded bg-dark-primary-container text-dark-on-primary-container text-xs font-medium"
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
                          className="px-3 py-1.5 rounded bg-dark-surface-container-high border border-dark-outline-variant text-xs"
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
        <section className="p-gutter-lg rounded-lg bg-dark-surface-container-low border border-dark-outline-variant flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-title text-lg font-semibold">All Listings</h2>
            <input
              type="search"
              value={listingQuery}
              onChange={(e) => setListingQuery(e.target.value)}
              placeholder="Search listing title..."
              className="rounded bg-dark-surface-container border border-dark-outline-variant px-3 py-1.5 text-sm"
            />
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-dark-outline-variant font-mono text-xs text-dark-on-surface-variant">
                  <th className="py-2 px-3">TITLE</th>
                  <th className="py-2 px-3">PRICE</th>
                  <th className="py-2 px-3">STATUS</th>
                  <th className="py-2 px-3">MODERATION</th>
                  <th className="py-2 px-3 text-right">ACTION</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-dark-outline-variant">
                {listings.map((item) => (
                  <tr key={item.id}>
                    <td className="py-2.5 px-3">
                      <Link to={`/listings/${item.id}`} className="hover:text-dark-primary">
                        {item.title}
                      </Link>
                    </td>
                    <td className="py-2.5 px-3 font-mono tabular-nums">
                      {formatInr(item.price_inr)}
                    </td>
                    <td className="py-2.5 px-3 font-mono text-xs">{item.status}</td>
                    <td className="py-2.5 px-3 font-mono text-xs">
                      {item.moderation_status || 'visible'}
                    </td>
                    <td className="py-2.5 px-3 text-right">
                      {item.moderation_status !== 'removed' && (
                        <button
                          type="button"
                          onClick={() => {
                            const reason = window.prompt('Reason for removing listing:');
                            if (reason && reason.trim().length >= 3) {
                              removeMut.mutate({ id: item.id, reason: reason.trim() });
                            }
                          }}
                          className="px-2.5 py-1 rounded bg-dark-error-container text-dark-on-error-container text-xs"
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
        <section className="p-gutter-lg rounded-lg bg-dark-surface-container-low border border-dark-outline-variant flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-title text-lg font-semibold">Student Accounts</h2>
            <input
              type="search"
              value={userQuery}
              onChange={(e) => setUserQuery(e.target.value)}
              placeholder="Search student name..."
              className="rounded bg-dark-surface-container border border-dark-outline-variant px-3 py-1.5 text-sm"
            />
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-dark-outline-variant font-mono text-xs text-dark-on-surface-variant">
                  <th className="py-2 px-3">NAME</th>
                  <th className="py-2 px-3">DEPARTMENT & YEAR</th>
                  <th className="py-2 px-3">STATUS</th>
                  <th className="py-2 px-3 text-right">ACTION</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-dark-outline-variant">
                {users.map((u) => (
                  <tr key={u.id}>
                    <td className="py-2.5 px-3 font-medium">
                      {u.full_name} {u.is_admin ? '(Admin)' : ''}
                    </td>
                    <td className="py-2.5 px-3 text-xs text-dark-on-surface-variant">
                      {u.academic_year} • {u.department}
                    </td>
                    <td className="py-2.5 px-3 font-mono text-xs">
                      <span
                        className={
                          u.status === 'active' ? 'text-success' : 'text-dark-error'
                        }
                      >
                        {u.status.toUpperCase()}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-right">
                      {u.status === 'active' ? (
                        <button
                          type="button"
                          onClick={() => {
                            const reason = window.prompt('Reason for suspension:');
                            if (reason && reason.trim().length >= 3) {
                              suspendMut.mutate({ id: u.id, reason: reason.trim() });
                            }
                          }}
                          className="px-2.5 py-1 rounded bg-dark-error-container text-dark-on-error-container text-xs"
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
                          className="px-2.5 py-1 rounded bg-dark-primary-container text-dark-on-primary-container text-xs"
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
        <section className="p-gutter-lg rounded-lg bg-dark-surface-container-low border border-dark-outline-variant flex flex-col gap-3">
          <h2 className="font-title text-lg font-semibold">Immutable Admin Audit Log</h2>
          {auditLogs.length === 0 ? (
            <p className="text-sm text-dark-on-surface-variant">No moderation actions recorded yet.</p>
          ) : (
            <div className="divide-y divide-dark-outline-variant">
              {auditLogs.slice(0, 20).map((log) => (
                <div key={log.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div>
                    <span className="font-mono text-dark-primary mr-2">{log.action}</span>
                    <span className="text-dark-on-surface">
                      {log.target_type}:{log.target_id}
                    </span>
                    {log.reason && (
                      <span className="text-dark-on-surface-variant ml-2">— {log.reason}</span>
                    )}
                  </div>
                  <span className="font-mono text-dark-on-surface-variant">
                    {formatRelativeTime(log.created_at)}
                  </span>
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
          className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4"
        >
          <div className="w-full max-w-lg rounded-lg bg-dark-surface-container-low border border-dark-outline-variant p-gutter-lg flex flex-col gap-4 max-h-[80vh]">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-headline text-lg font-semibold">
                  Reported Conversation Transcript
                </h3>
                <p className="font-mono text-xs text-warning">
                  Access audit-logged for Report #{chatInspect.report.id}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setChatInspect(null)}
                aria-label="Close transcript"
                className="w-8 h-8 rounded bg-dark-surface-container-high flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto flex flex-col gap-2 p-3 rounded bg-dark-surface-container border border-dark-outline-variant">
              {chatInspect.messages.length === 0 ? (
                <p className="text-xs text-dark-on-surface-variant">No messages in thread.</p>
              ) : (
                chatInspect.messages.map((m) => (
                  <div key={m.id} className="p-2 rounded bg-dark-surface-container-high text-xs">
                    <span className="font-mono text-dark-primary block">
                      Sender: {m.sender_id} • {formatRelativeTime(m.created_at)}
                    </span>
                    <p className="text-dark-on-surface mt-0.5">{m.body}</p>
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
