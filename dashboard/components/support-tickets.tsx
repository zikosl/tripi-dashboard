'use client';

import Link from 'next/link';
import {
  CheckCircle2,
  ExternalLink,
  LifeBuoy,
  MessageSquarePlus,
  RefreshCw,
  Send,
  ShieldCheck,
} from 'lucide-react';
import { FormEvent, useCallback, useEffect, useState } from 'react';
import {
  EmptyState,
  LoadingState,
  MetricCard,
  PageHeader,
  StatusBadge,
} from './ui/dashboard-ui';

type TicketSummary = {
  id: string;
  reference: string;
  subject: string;
  category:
    | 'ACCOUNT_VALIDATION'
    | 'CREDIT_TOP_UP'
    | 'TECHNICAL'
    | 'BOOKING_ISSUE'
    | 'OTHER';
  priority: 'LOW' | 'NORMAL' | 'HIGH' | 'URGENT';
  status: 'OPEN' | 'IN_PROGRESS' | 'WAITING_ON_AGENCY' | 'RESOLVED' | 'CLOSED';
  lastMessageAt: string;
  createdAt: string;
  organizer: {
    id: string;
    name: string;
    slug: string;
    status: string;
    isVerified: boolean;
  };
  messages: Array<{
    id: string;
    body: string;
    senderRole: string;
    createdAt: string;
  }>;
  _count: { messages: number };
};

type TicketDetail = {
  id: string;
  reference: string;
  subject: string;
  category: TicketSummary['category'];
  priority: TicketSummary['priority'];
  status: TicketSummary['status'];
  createdAt: string;
  organizer: {
    id: string;
    name: string;
    slug: string;
    email: string;
    phone?: string | null;
    city?: string | null;
    status: string;
    isVerified: boolean;
    creditBalance: string;
    creditExempt: boolean;
  };
  messages: Array<{
    id: string;
    body: string;
    senderRole: string;
    createdAt: string;
    sender: {
      id: string;
      firstName: string;
      lastName: string;
      role: string;
    };
  }>;
};

type TicketListResponse = {
  items: TicketSummary[];
  counts: {
    total: number;
    open: number;
    inProgress: number;
    waitingOnAgency: number;
    resolved: number;
  };
};

export function SupportTickets({
  ar,
  role,
}: {
  ar: boolean;
  role: 'admin' | 'organizer';
}) {
  const locale = ar ? 'ar' : 'en';
  const apiUrl = process.env.NEXT_PUBLIC_API_URL ?? '/api/v1';

  const [list, setList] = useState<TicketListResponse>();
  const [statusFilter, setStatusFilter] = useState<string>('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<TicketDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [detailLoading, setDetailLoading] = useState(false);
  const [error, setError] = useState<string>();

  // Reply state
  const [replyText, setReplyText] = useState('');
  const [replyBusy, setReplyBusy] = useState(false);

  // Create ticket modal (Organizer)
  const [createOpen, setCreateOpen] = useState(false);
  const [subject, setSubject] = useState('');
  const [category, setCategory] =
    useState<TicketSummary['category']>('ACCOUNT_VALIDATION');
  const [priority, setPriority] =
    useState<TicketSummary['priority']>('NORMAL');
  const [initialMessage, setInitialMessage] = useState('');
  const [createBusy, setCreateBusy] = useState(false);

  const loadList = useCallback(async () => {
    setLoading(true);
    setError(undefined);
    try {
      const qs = statusFilter ? `?status=${encodeURIComponent(statusFilter)}` : '';
      const res = await api<TicketListResponse>(
        `${apiUrl}/dashboard/tickets${qs}`,
      );
      setList(res);
      if (!selectedId && res.items.length > 0) {
        setSelectedId(res.items[0]!.id);
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setLoading(false);
    }
  }, [apiUrl, statusFilter, selectedId]);

  const loadDetail = useCallback(
    async (id: string) => {
      setDetailLoading(true);
      try {
        const res = await api<TicketDetail>(`${apiUrl}/dashboard/tickets/${id}`);
        setDetail(res);
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : String(cause));
      } finally {
        setDetailLoading(false);
      }
    },
    [apiUrl],
  );

  useEffect(() => {
    void loadList();
  }, [loadList]);

  useEffect(() => {
    if (selectedId) {
      void loadDetail(selectedId);
    } else {
      setDetail(null);
    }
  }, [selectedId, loadDetail]);

  async function handleCreateTicket(e: FormEvent) {
    e.preventDefault();
    if (createBusy) return;
    setCreateBusy(true);
    setError(undefined);
    try {
      const created = await api<{ id: string }>(`${apiUrl}/dashboard/tickets`, {
        method: 'POST',
        body: JSON.stringify({
          subject: subject.trim(),
          category,
          priority,
          message: initialMessage.trim(),
        }),
      });
      setCreateOpen(false);
      setSubject('');
      setInitialMessage('');
      setSelectedId(created.id);
      await loadList();
      await loadDetail(created.id);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setCreateBusy(false);
    }
  }

  async function handleReply(e: FormEvent) {
    e.preventDefault();
    if (!detail || !replyText.trim() || replyBusy) return;
    setReplyBusy(true);
    setError(undefined);
    try {
      const updated = await api<TicketDetail>(
        `${apiUrl}/dashboard/tickets/${detail.id}/messages`,
        {
          method: 'POST',
          body: JSON.stringify({ body: replyText.trim() }),
        },
      );
      setDetail(updated);
      setReplyText('');
      await loadList();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setReplyBusy(false);
    }
  }

  async function handleStatusChange(nextStatus: TicketSummary['status']) {
    if (!detail) return;
    setError(undefined);
    try {
      await api(`${apiUrl}/dashboard/tickets/${detail.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status: nextStatus }),
      });
      await Promise.all([loadDetail(detail.id), loadList()]);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    }
  }

  async function handleValidateAgencyFromTicket() {
    if (!detail || role !== 'admin') return;
    setError(undefined);
    try {
      await api(
        `${apiUrl}/dashboard/admin/organizers/${detail.organizer.id}/verification`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            verified: true,
            notes: `Validated from ticket ${detail.reference}`,
          }),
        },
      );
      await loadDetail(detail.id);
      await loadList();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    }
  }

  const categoryLabel = (cat: TicketSummary['category']) => {
    const map: Record<TicketSummary['category'], [string, string]> = {
      ACCOUNT_VALIDATION: ['تفعيل الحساب', 'Account validation'],
      CREDIT_TOP_UP: ['شحن الرصيد', 'Credit top-up'],
      TECHNICAL: ['دعم تقني', 'Technical'],
      BOOKING_ISSUE: ['مشكلة حجز', 'Booking issue'],
      OTHER: ['استفسار عام', 'General'],
    };
    return map[cat]?.[ar ? 0 : 1] ?? cat;
  };

  const statusLabel = (st: TicketSummary['status']) => {
    const map: Record<TicketSummary['status'], [string, string]> = {
      OPEN: ['مفتوحة', 'Open'],
      IN_PROGRESS: ['قيد المعالجة', 'In progress'],
      WAITING_ON_AGENCY: ['بانتظار رد الوكالة', 'Waiting on agency'],
      RESOLVED: ['تم الحل', 'Resolved'],
      CLOSED: ['مغلقة', 'Closed'],
    };
    return map[st]?.[ar ? 0 : 1] ?? st;
  };

  if (loading && !list) {
    return (
      <LoadingState
        label={ar ? 'جارٍ تحميل تذاكر الدعم…' : 'Loading support tickets…'}
      />
    );
  }

  return (
    <div className="credit-workspace">
      <PageHeader
        eyebrow={ar ? 'مركز الدعم والتذاكر' : 'Support desk'}
        title={
          role === 'admin'
            ? ar
              ? 'تذاكر دعم الوكالات'
              : 'Agency support tickets'
            : ar
              ? 'التواصل مع الإدارة'
              : 'Contact admin support'
        }
        description={
          role === 'admin'
            ? ar
              ? 'راجع طلبات التفعيل، شحن الرصيد، واستفسارات الوكالات وردّ عليها مباشرة مع إمكانية تفعيل الحساب من داخل التذكرة.'
              : 'Respond to agency validation requests, credit top-ups, and technical questions directly in one place.'
            : ar
              ? 'افتح تذكرة للتواصل المباشر مع إدارة تريبي لتفعيل حسابك، شحن الرصيد، أو طلب المساعدة.'
              : 'Open a support ticket to request account validation, credit top-ups, or assistance from the Tripi team.'
        }
        action={
          <div className="row-actions">
            <button
              className="secondary-action"
              onClick={() => void loadList()}
              type="button"
            >
              <RefreshCw size={14} />
              <span>{ar ? 'تحديث' : 'Refresh'}</span>
            </button>
            {role === 'organizer' && (
              <button
                className="primary-action"
                onClick={() => setCreateOpen(true)}
                type="button"
              >
                <MessageSquarePlus size={15} />
                <span>{ar ? 'تذكرة جديدة' : 'New ticket'}</span>
              </button>
            )}
          </div>
        }
      />

      {error && <p className="form-error">{error}</p>}

      {list && (
        <section className="grid metrics-grid">
          <MetricCard
            icon={<LifeBuoy size={16} />}
            label={ar ? 'إجمالي التذاكر' : 'Total tickets'}
            value={list.counts.total}
          />
          <MetricCard
            icon={<LifeBuoy size={16} />}
            label={ar ? 'مفتوحة' : 'Open'}
            value={list.counts.open}
          />
          <MetricCard
            icon={<RefreshCw size={16} />}
            label={ar ? 'بانتظار الرد' : 'Awaiting reply'}
            value={list.counts.inProgress + list.counts.waitingOnAgency}
          />
          <MetricCard
            icon={<CheckCircle2 size={16} />}
            label={ar ? 'تم حلها' : 'Resolved'}
            value={list.counts.resolved}
          />
        </section>
      )}

      <div className="agency-tabs">
        {(
          [
            ['', ar ? 'الكل' : 'All'],
            ['OPEN', ar ? 'مفتوحة' : 'Open'],
            ['WAITING_ON_AGENCY', ar ? 'رد الإدارة' : 'Admin replied'],
            ['RESOLVED', ar ? 'تم الحل' : 'Resolved'],
          ] as const
        ).map(([val, label]) => (
          <button
            key={val || 'all'}
            type="button"
            className={statusFilter === val ? 'active' : ''}
            onClick={() => setStatusFilter(val)}
          >
            {label}
          </button>
        ))}
      </div>

      {!list?.items.length ? (
        <EmptyState
          icon={<LifeBuoy />}
          title={ar ? 'لا توجد تذاكر دعم بعد' : 'No support tickets yet'}
          description={
            role === 'organizer'
              ? ar
                ? 'اضغط "تذكرة جديدة" للتواصل مع إدارة تريبي.'
                : 'Click "New ticket" to message the Tripi admin team.'
              : ar
                ? 'ستظهر هنا تذاكر الوكالات فور إرسالها.'
                : 'Agency support requests will appear here as soon as they are submitted.'
          }
          action={
            role === 'organizer' ? (
              <button
                className="primary-action"
                onClick={() => setCreateOpen(true)}
                type="button"
              >
                <MessageSquarePlus size={15} />
                <span>{ar ? 'تذكرة جديدة' : 'New ticket'}</span>
              </button>
            ) : undefined
          }
        />
      ) : (
        <div className="ticket-split">
          {/* Ticket List */}
          <aside className="card ticket-list-pane">
            {list.items.map((item) => {
              const active = item.id === selectedId;
              const preview = item.messages[0]?.body ?? '';
              return (
                <button
                  key={item.id}
                  type="button"
                  className={`unstyled ticket-row${active ? ' is-active' : ''}`}
                  onClick={() => setSelectedId(item.id)}
                >
                  <div className="ticket-row-top">
                    <span className="pill-neutral ltr-data">
                      {item.reference}
                    </span>
                    <StatusBadge
                      value={
                        item.status === 'RESOLVED' || item.status === 'CLOSED'
                          ? 'APPROVED'
                          : item.status === 'OPEN'
                            ? 'PENDING'
                            : 'IN_REVIEW'
                      }
                      label={statusLabel(item.status)}
                    />
                  </div>
                  <strong className="ticket-row-subject">{item.subject}</strong>
                  <div className="ticket-row-meta">
                    {role === 'admin' && (
                      <span>{item.organizer.name} · </span>
                    )}
                    <span>{categoryLabel(item.category)}</span>
                  </div>
                  {preview && (
                    <p className="ticket-row-preview">{preview}</p>
                  )}
                </button>
              );
            })}
          </aside>

          {/* Ticket Conversation Thread */}
          <section className="card ticket-thread-pane">
            {detailLoading || !detail ? (
              <LoadingState
                label={ar ? 'جارٍ تحميل المحادثة…' : 'Loading conversation…'}
              />
            ) : (
              <>
                <header className="ticket-thread-head">
                  <div>
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 8,
                        flexWrap: 'wrap',
                        marginBottom: 4,
                      }}
                    >
                      <span className="pill-neutral ltr-data">
                        {detail.reference}
                      </span>
                      <span className="pill-neutral">
                        {categoryLabel(detail.category)}
                      </span>
                      <StatusBadge
                        value={
                          detail.status === 'RESOLVED' ||
                          detail.status === 'CLOSED'
                            ? 'APPROVED'
                            : detail.status === 'OPEN'
                              ? 'PENDING'
                              : 'IN_REVIEW'
                        }
                        label={statusLabel(detail.status)}
                      />
                    </div>
                    <h2 style={{ margin: 0, fontSize: 17 }}>
                      {detail.subject}
                    </h2>
                  </div>

                  <div className="row-actions">
                    {detail.status !== 'RESOLVED' &&
                      detail.status !== 'CLOSED' && (
                        <button
                          className="secondary-action"
                          onClick={() => void handleStatusChange('RESOLVED')}
                          type="button"
                        >
                          <CheckCircle2 size={14} />
                          <span>{ar ? 'تم الحل' : 'Mark resolved'}</span>
                        </button>
                      )}
                    {(detail.status === 'RESOLVED' ||
                      detail.status === 'CLOSED') && (
                      <button
                        className="secondary-action"
                        onClick={() => void handleStatusChange('OPEN')}
                        type="button"
                      >
                        {ar ? 'إعادة فتح' : 'Reopen'}
                      </button>
                    )}
                  </div>
                </header>

                {role === 'admin' && (
                  <div className="ticket-agency-bar">
                    <div>
                      <strong>{detail.organizer.name}</strong>
                      <span className="muted">
                        {' '}
                        · {detail.organizer.email}
                        {detail.organizer.phone
                          ? ` · ${detail.organizer.phone}`
                          : ''}
                        {' · '}
                        {ar ? 'الرصيد:' : 'Credit:'}{' '}
                        {detail.organizer.creditBalance} DZD
                      </span>
                    </div>
                    <div className="row-actions">
                      {detail.organizer.status !== 'APPROVED' && (
                        <button
                          className="row-action"
                          onClick={() => void handleValidateAgencyFromTicket()}
                          type="button"
                        >
                          <ShieldCheck size={14} />
                          <span>
                            {ar ? 'تفعيل وتوثيق الوكالة' : 'Validate agency'}
                          </span>
                        </button>
                      )}
                      <Link
                        className="row-action secondary-action"
                        href={`/${locale}/admin/organizers/${detail.organizer.id}`}
                      >
                        <ExternalLink size={13} />
                        <span>{ar ? 'ملف الوكالة' : 'Workspace'}</span>
                      </Link>
                    </div>
                  </div>
                )}

                <div className="ticket-messages">
                  {detail.messages.map((msg) => {
                    const fromAdmin = msg.senderRole === 'SUPER_ADMIN';
                    return (
                      <article
                        key={msg.id}
                        className={`ticket-bubble${fromAdmin ? ' is-admin' : ' is-agency'}`}
                      >
                        <div className="ticket-bubble-head">
                          <strong>
                            {fromAdmin
                              ? ar
                                ? 'إدارة تريبي'
                                : 'Tripi Admin'
                              : `${msg.sender.firstName} ${msg.sender.lastName}`}
                          </strong>
                          <time className="ltr-data">
                            {new Intl.DateTimeFormat(
                              ar ? 'ar-DZ' : 'en-GB',
                              {
                                dateStyle: 'short',
                                timeStyle: 'short',
                              },
                            ).format(new Date(msg.createdAt))}
                          </time>
                        </div>
                        <p>{msg.body}</p>
                      </article>
                    );
                  })}
                </div>

                {detail.status !== 'CLOSED' && (
                  <form
                    className="ticket-reply-box"
                    onSubmit={(e) => void handleReply(e)}
                  >
                    <textarea
                      rows={3}
                      required
                      placeholder={
                        ar ? 'اكتب ردك هنا…' : 'Write your reply…'
                      }
                      value={replyText}
                      onChange={(e) => setReplyText(e.target.value)}
                    />
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'flex-end',
                      }}
                    >
                      <button
                        className="primary-action"
                        disabled={replyBusy || !replyText.trim()}
                        type="submit"
                      >
                        <Send size={14} />
                        <span>
                          {replyBusy
                            ? ar
                              ? 'جارٍ الإرسال…'
                              : 'Sending…'
                            : ar
                              ? 'إرسال الرد'
                              : 'Send reply'}
                        </span>
                      </button>
                    </div>
                  </form>
                )}
              </>
            )}
          </section>
        </div>
      )}

      {createOpen && (
        <div className="modal-backdrop" role="dialog" aria-modal="true">
          <form
            className="card modal-card"
            onSubmit={(e) => void handleCreateTicket(e)}
          >
            <h3>{ar ? 'فتح تذكرة دعم جديدة' : 'Open a new support ticket'}</h3>
            <label className="field-stack">
              <span>{ar ? 'الموضوع' : 'Subject'}</span>
              <input
                required
                minLength={3}
                placeholder={
                  ar
                    ? 'مثال: طلب تفعيل حساب الوكالة'
                    : 'e.g. Request agency account validation'
                }
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
              />
            </label>
            <div className="modal-row-2">
              <label className="field-stack">
                <span>{ar ? 'التصنيف' : 'Category'}</span>
                <select
                  value={category}
                  onChange={(e) =>
                    setCategory(e.target.value as TicketSummary['category'])
                  }
                >
                  <option value="ACCOUNT_VALIDATION">
                    {ar ? 'تفعيل الحساب' : 'Account validation'}
                  </option>
                  <option value="CREDIT_TOP_UP">
                    {ar ? 'شحن الرصيد' : 'Credit top-up'}
                  </option>
                  <option value="BOOKING_ISSUE">
                    {ar ? 'مشكلة حجز' : 'Booking issue'}
                  </option>
                  <option value="TECHNICAL">
                    {ar ? 'دعم تقني' : 'Technical'}
                  </option>
                  <option value="OTHER">{ar ? 'أخرى' : 'Other'}</option>
                </select>
              </label>
              <label className="field-stack">
                <span>{ar ? 'الأولوية' : 'Priority'}</span>
                <select
                  value={priority}
                  onChange={(e) =>
                    setPriority(e.target.value as TicketSummary['priority'])
                  }
                >
                  <option value="NORMAL">{ar ? 'عادية' : 'Normal'}</option>
                  <option value="HIGH">{ar ? 'مهمة' : 'High'}</option>
                  <option value="URGENT">{ar ? 'عاجلة' : 'Urgent'}</option>
                </select>
              </label>
            </div>
            <label className="field-stack">
              <span>{ar ? 'الرسالة والتفاصيل' : 'Message'}</span>
              <textarea
                rows={4}
                required
                minLength={3}
                placeholder={
                  ar
                    ? 'اكتب تفاصيل طلبك أو رقم السجل التجاري لتسريع المراجعة…'
                    : 'Share the details of your request…'
                }
                value={initialMessage}
                onChange={(e) => setInitialMessage(e.target.value)}
              />
            </label>
            <div className="modal-actions">
              <button
                className="secondary-action"
                type="button"
                onClick={() => setCreateOpen(false)}
              >
                {ar ? 'إلغاء' : 'Cancel'}
              </button>
              <button
                className="primary-action"
                disabled={createBusy}
                type="submit"
              >
                {createBusy
                  ? ar
                    ? 'جارٍ الإرسال…'
                    : 'Submitting…'
                  : ar
                    ? 'إرسال التذكرة'
                    : 'Submit ticket'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const token = sessionStorage.getItem('tripi.accessToken');
  const response = await fetch(url, {
    cache: 'no-store',
    ...init,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
      ...init?.headers,
    },
  });
  const payload = (await response.json().catch(() => ({}))) as {
    data?: T;
    error?: { message?: string | string[] };
    message?: string;
  };
  if (!response.ok) {
    throw new Error(
      Array.isArray(payload.error?.message)
        ? payload.error.message.join(' ')
        : (payload.error?.message ?? payload.message ?? 'Request failed.'),
    );
  }
  return payload.data ?? (payload as T);
}
