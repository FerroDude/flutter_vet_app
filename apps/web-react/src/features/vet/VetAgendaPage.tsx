import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { AlertTriangle, CalendarCheck, CalendarDays, MapPin, MessageSquare, PawPrint, Pencil, Plus, Trash2, User } from 'lucide-react';
import { AppointmentRequestStatus, MessageType, type AppointmentRequest } from '@vetplus/shared';
import { useAuth } from '@/auth/AuthProvider';
import { useActiveClinic } from '@/app/ClinicProvider';
import { useVetAppointments } from '@/lib/useVetAppointments';
import { useUrlParams } from '@/lib/useUrlParams';
import { useCalendarView } from '@/lib/calendarParams';
import { deleteEvent, type AppointmentEvent } from '@/lib/eventService';
import {
  confirmRequest,
  denyRequest,
  releaseRequest,
  useClinicRequests,
} from '@/lib/appointmentRequestService';
import { findOrCreateOneOnOneChat, sendMessage } from '@/lib/chatService';
import { chatRoomPath } from '@/features/chat/useSelectedChatRoom';
import {
  REQUEST_STATUS,
  TIME_PREFERENCE_LABEL,
  TIME_WINDOW,
  dateTimeFmt,
  dayHeadFmt,
  dayKey,
  dayShortFmt,
  errorMessage,
  eventTitle,
  preferredRange,
  sameDay,
  startOfDay,
  timeFmt,
  timePreferenceText,
} from '@/lib/format';
import { defaultRequestSlot, requestWindowError } from '@/lib/requestWindow';
import { cn } from '@/lib/cn';
import { PageHeader } from '@/components/ui/PageHeader';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { EmptyState } from '@/components/ui/EmptyState';
import { TextField } from '@/components/ui/TextField';
import { TimeField } from '@/components/ui/TimeField';
import { Textarea } from '@/components/ui/Textarea';
import { MonthGrid } from '@/components/ui/MonthGrid';
import { useConfirm } from '@/components/ui/Confirm';
import { t } from '@/i18n';
import { toLocalInput } from '@/features/calendar/EventFormDialog';
import { AddToCalendar } from '@/features/calendar/AddToCalendar';
import { syncGcal, useGcalStatus } from '@/lib/gcalService';
import { VetAppointmentDialog } from './VetAppointmentDialog';

/** Vet agenda: pending requests to answer, the month calendar and upcoming visits. */
export function VetAgendaPage() {
  const { firebaseUser, profile } = useAuth();
  const navigate = useNavigate();
  const confirm = useConfirm();
  const uid = firebaseUser?.uid ?? '';
  const vetName = profile?.displayName?.trim() || profile?.email || t('common.vet');
  const { clinicId, members } = useActiveClinic();
  const { appointments: allAppointments, error } = useVetAppointments(clinicId);
  const { data: gcalStatus } = useGcalStatus(uid);
  const gcalConnected = Boolean(gcalStatus?.connected);
  const { mine: myRequests, pool: poolRequests } = useClinicRequests(clinicId, uid);

  // Agenda scope: mine (default), everyone, or one vet of the clinic.
  const [params, patch] = useUrlParams();
  const scope = params.get('scope') ?? 'mine';
  const setScope = (v: string) => patch({ scope: v === 'mine' ? null : v });
  const vets = useMemo(
    () => [...members].filter((m) => m.active).sort((a, b) => a.displayName.localeCompare(b.displayName)),
    [members],
  );
  const appointments = useMemo(() => {
    if (scope === 'all') return allAppointments;
    const who = scope === 'mine' ? uid : scope;
    return allAppointments.filter((a) => (a.vetId ?? a.bookedByVetId) === who);
  }, [allAppointments, scope, uid]);

  const myPending = myRequests
    .filter((r) => r.status === AppointmentRequestStatus.pending)
    .reverse();
  const poolPending = poolRequests
    .filter((r) => r.status === AppointmentRequestStatus.pending)
    .reverse();
  const handled = myRequests.filter(
    (r) =>
      r.status === AppointmentRequestStatus.confirmed ||
      r.status === AppointmentRequestStatus.denied,
  );

  const { month, day, setMonth, setDay } = useCalendarView();
  const showHandled = params.get('handled') === '1';
  const setShowHandled = (v: boolean) => patch({ handled: v ? '1' : null });
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<AppointmentEvent | null>(null);
  const [answering, setAnswering] = useState<{ request: AppointmentRequest; mode: 'confirm' | 'deny' } | null>(null);

  const byDay = useMemo(() => {
    const m = new Map<string, AppointmentEvent[]>();
    appointments.forEach((a) => {
      const k = dayKey(a.dateTime);
      (m.get(k) ?? m.set(k, []).get(k)!).push(a);
    });
    return m;
  }, [appointments]);

  const selected = byDay.get(dayKey(day)) ?? [];

  const openNew = () => {
    setEditing(null);
    setDialogOpen(true);
  };

  const cancel = async (a: AppointmentEvent) => {
    const cancelled = Boolean(a.cancelledAt);
    const ok = await confirm({
      title: cancelled ? t('vetAgenda.removeTitle') : t('vetAgenda.cancelTitle'),
      description: cancelled
        ? t('vetAgenda.removeDesc')
        : a.clientName
          ? t('vetAgenda.cancelDesc.with', { name: a.clientName })
          : t('vetAgenda.cancelDesc'),
      confirmLabel: cancelled ? t('common.remove') : t('vetAgenda.cancelAppt'),
      cancelLabel: t('common.keep'),
      danger: true,
    });
    if (!ok) return;
    try {
      await deleteEvent(a.userId, a.id);
      toast.success(cancelled ? t('vetAgenda.removed') : t('vetAgenda.cancelled'));
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  const openChat = async (r: AppointmentRequest) => {
    try {
      const roomId = await findOrCreateOneOnOneChat({
        clinicId,
        petOwnerId: r.petOwnerId,
        petOwnerName: r.petOwnerName,
        vetId: uid,
        vetName,
      });
      navigate(chatRoomPath(roomId));
    } catch (e) {
      toast.error(errorMessage(e, t('vet.chatOpenFailed')));
    }
  };

  const passRequest = async (r: AppointmentRequest) => {
    const ok = await confirm({
      title: t('requests.passTitle'),
      description: t('requests.passDesc'),
      confirmLabel: t('chat.pass'),
    });
    if (!ok) return;
    try {
      await releaseRequest(r.id);
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  const requestButtons = (r: AppointmentRequest, isPool: boolean) => (
    <>
      {isPool ? (
        <span className="mr-auto rounded-full bg-secondary px-2 py-1 text-xs font-medium text-muted-foreground">
          {t('requests.anyVet')}
        </span>
      ) : (
        <span className="mr-auto flex items-center gap-2">
          <span className="rounded-full bg-primary-light px-2 py-1 text-xs font-medium text-primary">
            {t('requests.forYou')}
          </span>
          <button
            type="button"
            onClick={() => void passRequest(r)}
            className="text-xs font-medium text-muted-foreground hover:text-foreground hover:underline"
          >
            {t('chat.pass')}
          </button>
        </span>
      )}
      <Button variant="ghost" className="h-9" onClick={() => void openChat(r)}>
        <MessageSquare size={15} /> Chat
      </Button>
      <Button
        variant="outline"
        className="h-9"
        onClick={() => setAnswering({ request: r, mode: 'deny' })}
      >
        {t('vetAgenda.deny')}
      </Button>
      <Button className="h-9" onClick={() => setAnswering({ request: r, mode: 'confirm' })}>
        {t('common.confirm')}
      </Button>
    </>
  );

  return (
    <div>
      <PageHeader
        eyebrow={t('nav.agenda')}
        title={t('nav.agenda')}
        subtitle={t('vetAgenda.subtitle')}
        actions={
          <Button onClick={openNew}>
            <Plus size={16} /> {t('vetAgenda.new')}
          </Button>
        }
      />

      {error && (
        <p className="mb-4 rounded-(--radius-md) bg-destructive/10 p-3 text-sm text-destructive">
          {t('vetAgenda.loadFailed')}
        </p>
      )}

      {(myPending.length > 0 || poolPending.length > 0) && (
        <section className="mb-6">
          <h2 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            {t('vetAgenda.pending', { count: myPending.length + poolPending.length })}
          </h2>
          <div className="space-y-2">
            {myPending.map((r) => (
              <RequestCard key={r.id} request={r}>
                {requestButtons(r, false)}
              </RequestCard>
            ))}
            {poolPending.map((r) => (
              <RequestCard key={r.id} request={r}>
                {requestButtons(r, true)}
              </RequestCard>
            ))}
          </div>
        </section>
      )}

      {vets.length > 1 && (
        <div className="mb-4 flex items-center gap-2">
          <label htmlFor="agenda-scope" className="text-sm text-muted-foreground">
            {t('vetAgenda.showAppts')}
          </label>
          <select
            id="agenda-scope"
            value={scope}
            onChange={(e) => setScope(e.target.value)}
            className="h-9 rounded-(--radius-md) border border-input bg-card px-2 text-sm text-foreground focus-visible:border-ring focus-visible:outline-1 focus-visible:outline-offset-0 focus-visible:outline-ring"
          >
            <option value="mine">{t('vetAgenda.mine')}</option>
            <option value="all">{t('vetAgenda.all')}</option>
            {vets.map((m) => (
              <option key={m.uid} value={m.uid}>
                {m.displayName}
              </option>
            ))}
          </select>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-[1.3fr_1fr]">
        <MonthGrid
          month={month}
          selected={day}
          onMonthChange={setMonth}
          onSelect={setDay}
          marks={(d, isSel) => {
            const n = byDay.get(dayKey(d))?.filter((a) => !a.cancelledAt).length ?? 0;
            return n ? (
              <span
                className={cn(
                  'mt-0.5 rounded-full px-1.5 text-[10px] font-semibold leading-4',
                  isSel ? 'bg-primary-foreground text-primary' : 'bg-primary-light text-primary',
                )}
              >
                {n}
              </span>
            ) : null;
          }}
        />

        <div className="space-y-6">
          <section>
            <h2 className="mb-3 font-display text-lg font-semibold text-foreground first-letter:uppercase">
              {dayHeadFmt.format(day)}
            </h2>
            {selected.length === 0 ? (
              <EmptyState icon={<CalendarDays size={32} />} title={t('vetAgenda.noAppointments')} description={t('vetAgenda.nothingDay')} />
            ) : (
              <div className="space-y-2">
                {selected.map((a) => (
                  <AppointmentRow
                    key={`${a.userId}/${a.id}`}
                    a={a}
                    showVet={scope !== 'mine'}
                    gcalConnected={gcalConnected}
                    onClient={() => navigate(`/clients/${a.userId}`)}
                    onEdit={() => {
                      setEditing(a);
                      setDialogOpen(true);
                    }}
                    onCancel={() => void cancel(a)}
                  />
                ))}
              </div>
            )}
          </section>
        </div>
      </div>

      {handled.length > 0 && (
        <section className="mt-8">
          <button
            type="button"
            onClick={() => setShowHandled(!showHandled)}
            className="text-sm font-medium text-muted-foreground hover:text-foreground"
            aria-expanded={showHandled}
          >
            {showHandled ? t('vetAgenda.hide') : t('vetAgenda.show')} {t('vetAgenda.handled', { count: handled.length })}
          </button>
          {showHandled && (
            <div className="mt-3 space-y-2">
              {handled.map((r) => (
                <RequestCard key={r.id} request={r} />
              ))}
            </div>
          )}
        </section>
      )}

      <VetAppointmentDialog
        open={dialogOpen}
        onClose={() => {
          setDialogOpen(false);
          setEditing(null);
        }}
        vetId={uid}
        vetName={vetName}
        clinicId={clinicId}
        defaultDay={day}
        existing={editing}
        others={appointments.filter((a) => !a.cancelledAt)}
      />

      <AnswerDialog
        answering={answering}
        onClose={() => setAnswering(null)}
        clinicId={clinicId}
        vetId={uid}
        vetName={vetName}
      />
    </div>
  );
}

function RequestCard({ request: r, children }: { request: AppointmentRequest; children?: React.ReactNode }) {
  const status = REQUEST_STATUS[r.status];
  return (
    <Card className="p-4">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className={cn('rounded-full px-2 py-0.5 text-xs font-semibold', status.classes)}>{status.label}</span>
        <span className="inline-flex items-center gap-1 font-medium text-foreground">
          <PawPrint size={14} className="text-primary" /> {r.petName}
          {r.petSpecies && <span className="font-normal text-muted-foreground">· {r.petSpecies}</span>}
        </span>
        <span className="text-muted-foreground">· {r.petOwnerName}</span>
      </div>
      <p className="mt-1 text-xs text-muted-foreground">
        {r.status === AppointmentRequestStatus.confirmed && r.bookedDateTime
          ? t('agenda.bookedFor', { date: dateTimeFmt.format(r.bookedDateTime) })
          : `${preferredRange(r.preferredDateStart, r.preferredDateEnd)} · ${TIME_PREFERENCE_LABEL[r.timePreference]}`}
      </p>
      <p className="mt-2 whitespace-pre-wrap break-words text-sm text-foreground">{r.reason}</p>
      {r.notes && <p className="mt-1 whitespace-pre-wrap break-words text-sm text-muted-foreground">{r.notes}</p>}
      {r.responseMessage && (
        <p className="mt-2 rounded-(--radius-sm) bg-secondary p-2 text-xs italic text-muted-foreground">
          {r.responseMessage}
        </p>
      )}
      {children && <div className="mt-3 flex flex-wrap justify-end gap-2">{children}</div>}
    </Card>
  );
}

export function AppointmentRow({
  a,
  showVet = false,
  gcalConnected,
  onClient,
  onEdit,
  onCancel,
}: {
  a: AppointmentEvent;
  /** Clinic-wide view: whose appointment this is. */
  showVet?: boolean;
  gcalConnected: boolean;
  onClient: () => void;
  onEdit: () => void;
  onCancel: () => void;
}) {
  const cancelled = Boolean(a.cancelledAt);
  const [retrying, setRetrying] = useState(false);
  const gcalSynced =
    a.gcal?.status === 'synced' &&
    (!a.updatedAt || (a.gcal.syncedAt !== null && a.gcal.syncedAt >= a.updatedAt));
  return (
    <Card className={cn('p-3', cancelled && 'opacity-70')}>
      <div className="flex items-start gap-3">
        <div className="w-14 shrink-0 text-center">
          <p className="font-display text-lg font-bold tabular-nums leading-tight text-foreground">
            {timeFmt.format(a.dateTime)}
          </p>
        </div>
        <div className="min-w-0 flex-1">
          <p className={cn('break-words font-medium text-foreground', cancelled && 'line-through opacity-60')}>
            {eventTitle(a.title)}
          </p>
          <p className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-muted-foreground">
            <button
              type="button"
              onClick={onClient}
              className="inline-flex items-center gap-1 text-left hover:text-foreground hover:underline"
            >
              <User size={12} className="shrink-0" /> {a.clientName || t('common.client')}
            </button>
            {a.petName &&
              (a.petId ? (
                <Link
                  to={`/clients/${a.userId}/pets/${a.petId}`}
                  className="inline-flex items-center gap-1 hover:text-foreground hover:underline"
                >
                  <PawPrint size={12} /> {a.petName}
                </Link>
              ) : (
                <span className="inline-flex items-center gap-1">
                  <PawPrint size={12} /> {a.petName}
                </span>
              ))}
            {a.location && (
              <span className="inline-flex items-center gap-1">
                <MapPin size={12} /> {a.location}
              </span>
            )}
            {showVet && a.vetName && (
              <span className="inline-flex items-center gap-1">{a.vetName}</span>
            )}
            {!cancelled &&
              (gcalConnected ? (
                a.gcal?.status === 'error' ? (
                  <button
                    type="button"
                    disabled={retrying}
                    onClick={() => {
                      setRetrying(true);
                      void syncGcal({ clientId: a.userId, eventId: a.id })
                        .catch((e) => toast.error(errorMessage(e, t('gcal.failed'))))
                        .finally(() => setRetrying(false));
                    }}
                    aria-label={t('gcal.retry')}
                    title={a.gcal.error ?? t('gcal.error')}
                    className="inline-flex items-center gap-1 font-medium text-destructive hover:underline"
                  >
                    <AlertTriangle size={13} /> {t('gcal.error')}
                  </button>
                ) : gcalSynced ? (
                  <span className="inline-flex items-center gap-1 font-medium text-primary">
                    <CalendarCheck size={13} /> {t('gcal.synced')}
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1">{t('gcal.syncing')}</span>
                )
              ) : (
                <AddToCalendar
                  item={{
                    id: a.id,
                    title: `${eventTitle(a.title)} · ${a.clientName || t('common.client')}${a.petName ? ` (${a.petName})` : ''}`,
                    start: a.dateTime,
                    details: a.description,
                    location: a.location ?? undefined,
                  }}
                />
              ))}
          </p>
          {cancelled && (
            <p className="mt-1 text-xs text-destructive">
              {a.cancelReason
                ? t('vetAgenda.cancelledByClientReason', { reason: a.cancelReason })
                : t('vetAgenda.cancelledByClient')}
            </p>
          )}
          {a.description && (
            <p className="mt-1 whitespace-pre-wrap break-words text-xs text-muted-foreground">{a.description}</p>
          )}
        </div>
        <div className="flex shrink-0 items-center gap-1">
          {!cancelled && (
            <button
              type="button"
              onClick={onEdit}
              aria-label={t('vetAgenda.editAppt')}
              className="inline-flex h-9 w-9 items-center justify-center rounded-(--radius-sm) text-muted-foreground hover:bg-secondary"
            >
              <Pencil size={15} />
            </button>
          )}
          <button
            type="button"
            onClick={onCancel}
            aria-label={cancelled ? t('common.remove') : t('vetAgenda.cancelAppt')}
            className="inline-flex h-9 w-9 items-center justify-center rounded-(--radius-sm) text-muted-foreground hover:bg-secondary hover:text-destructive"
          >
            <Trash2 size={15} />
          </button>
        </div>
      </div>
    </Card>
  );
}

/** Confirm (pick the time) or deny (reason required) a request. */
function AnswerDialog({
  answering,
  onClose,
  clinicId,
  vetId,
  vetName,
}: {
  answering: { request: AppointmentRequest; mode: 'confirm' | 'deny' } | null;
  onClose: () => void;
  clinicId: string;
  vetId: string;
  vetName: string;
}) {
  const r = answering?.request;
  const isConfirm = answering?.mode === 'confirm';
  const [day, setDay] = useState('');
  const [time, setTime] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [lastId, setLastId] = useState<string | null>(null);

  // Reset the form whenever a different request is opened.
  const key = answering ? `${answering.request.id}/${answering.mode}` : null;
  if (key !== lastId) {
    setLastId(key);
    setMessage('');
    if (r) {
      const s = toLocalInput(defaultRequestSlot(r));
      setDay(s.slice(0, 10));
      setTime(s.slice(11));
    }
  }

  const timeWindow = r ? TIME_WINDOW[r.timePreference] : null;
  const windowPassed = r ? startOfDay(r.preferredDateEnd).getTime() < startOfDay(new Date()).getTime() : false;

  const submit = async () => {
    if (!r) return;
    setBusy(true);
    try {
      if (isConfirm) {
        const dateTime = new Date(`${day}T${time || '00:00'}`);
        if (!day || !time || Number.isNaN(dateTime.getTime())) throw new Error(t('vetAgenda.pickDateTime'));
        const werr = requestWindowError(r, dateTime);
        if (werr) throw new Error(werr);
        const note = message.trim() || null;
        await confirmRequest({ request: r, clinicId, vetId, vetName, dateTime, message: note });
        try {
          const roomId = await findOrCreateOneOnOneChat({
            clinicId,
            petOwnerId: r.petOwnerId,
            petOwnerName: r.petOwnerName,
            vetId,
            vetName,
          });
          await sendMessage({
            roomId,
            senderId: vetId,
            senderName: vetName,
            senderRole: 'vet',
            content: t('vetAgenda.confirmMessage', {
              date: dateTimeFmt.format(dateTime),
              pet: r.petName,
              note: note ? ` ${note}` : '',
            }),
            type: MessageType.text,
            metadata: { kind: 'appointment_confirmed', requestId: r.id },
          });
          toast.success(t('vetAgenda.confirmedOk'));
        } catch {
          toast.warning(t('vetAgenda.confirmWarnFailed'));
        }
      } else {
        if (!message.trim()) throw new Error(t('vetAgenda.denyReasonRequired'));
        await denyRequest({ requestId: r.id, vetId, vetName, message: message.trim() });
        toast.success(t('vetAgenda.denied'));
      }
      onClose();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      open={Boolean(answering)}
      onClose={() => (busy ? undefined : onClose())}
      title={isConfirm ? t('vetAgenda.confirmTitle') : t('vetAgenda.denyTitle')}
      description={
        r
          ? isConfirm
            ? t('vetAgenda.pickTime', { pet: r.petName })
            : t('vetAgenda.denyDesc', { pet: r.petName })
          : undefined
      }
      footer={
        <>
          <Button variant="outline" disabled={busy} onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button
            variant={isConfirm ? 'primary' : 'destructive'}
            loading={busy}
            disabled={isConfirm && windowPassed}
            onClick={() => void submit()}
          >
            {isConfirm ? t('common.confirm') : t('vetAgenda.denyTitle')}
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        {isConfirm && r && (
          <>
            <p className="text-xs text-muted-foreground">
              {t('vetAgenda.requested', {
                range: sameDay(r.preferredDateStart, r.preferredDateEnd)
                  ? dayShortFmt.format(r.preferredDateStart)
                  : `${dayShortFmt.format(r.preferredDateStart)} – ${dayShortFmt.format(r.preferredDateEnd)}`,
                pref: timePreferenceText(r.timePreference),
              })}
            </p>
            {windowPassed ? (
              <p className="text-sm text-muted-foreground">
                {t('vetAgenda.windowPassed')}
              </p>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2">
                <TextField
                  label={t('vetAgenda.day')}
                  type="date"
                  min={toLocalInput(r.preferredDateStart).slice(0, 10)}
                  max={toLocalInput(r.preferredDateEnd).slice(0, 10)}
                  value={day}
                  onChange={(e) => setDay(e.target.value)}
                />
                <TimeField
                  label={t('time.hour')}
                  minuteStep={15}
                  minHour={timeWindow?.[0] ?? 0}
                  maxHour={timeWindow?.[1] ?? 23}
                  value={time}
                  onChange={setTime}
                />
              </div>
            )}
          </>
        )}
        <Textarea
          label={isConfirm ? t('vetAgenda.noteForClient') : t('appointment.reason')}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          placeholder={isConfirm ? t('vetAgenda.notePlaceholder') : t('vetAgenda.denyPlaceholder')}
        />
      </div>
    </Dialog>
  );
}
