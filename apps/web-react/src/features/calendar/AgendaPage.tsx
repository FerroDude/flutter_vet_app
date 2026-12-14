import { useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import {
  Activity,
  BellPlus,
  Building2,
  CalendarClock,
  CalendarDays,
  Check,
  Clock,
  MapPin,
  MessageSquare,
  PawPrint,
  Pencil,
  Pill,
  Plus,
  Stethoscope,
  Trash2,
} from 'lucide-react';
import {
  AppointmentRequestStatus,
  EventType,
  dosesExpectedOnDate,
  dosesTakenOnDate,
  isActive,
  isDoseScheduledOnDate,
  type AppointmentRequest,
  type Medication,
  type PetSymptom,
} from '@vetplus/shared';
import { useAuth } from '@/auth/AuthProvider';
import { useActiveClinic } from '@/app/ClinicProvider';
import { useCollection } from '@/lib/useFirestore';
import { eventsQuery, mapEvent, deleteEvent, setEventCompleted, isCancelled, type CalendarEvent } from '@/lib/eventService';
import { petsQuery, mapPet, deleteSymptom, type Pet } from '@/lib/petService';
import { logDoseTaken } from '@/lib/medicationService';
import { useAllMedications } from '@/lib/useAllMedications';
import { useAllSymptoms } from '@/lib/useAllSymptoms';
import { cancelRequest, useRequests } from '@/lib/appointmentRequestService';
import {
  REQUEST_STATUS,
  TIME_PREFERENCE_LABEL,
  dateTimeFmt,
  dayHeadFmt,
  dayKey,
  errorMessage,
  eventTitle,
  preferredRange,
  startOfDay,
  timeFmt,
} from '@/lib/format';
import { symptomLabel } from '@/lib/medText';
import { t } from '@/i18n';
import { cn } from '@/lib/cn';
import { PageHeader } from '@/components/ui/PageHeader';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { EmptyState } from '@/components/ui/EmptyState';
import { MonthGrid, Dots } from '@/components/ui/MonthGrid';
import { useConfirm } from '@/components/ui/Confirm';
import { MedicationFormDialog } from '@/features/medications/MedicationFormDialog';
import { SymptomFormDialog } from '@/features/symptoms/SymptomFormDialog';
import { PetPickerDialog } from '@/features/pets/PetPickerDialog';
import { EventFormDialog } from './EventFormDialog';
import { RequestFormDialog } from './RequestFormDialog';

type AddType = 'reminder' | 'medication' | 'symptom';

const vetBooked = (e: CalendarEvent) => e.type === EventType.appointment && Boolean(e.bookedByVetId);

/** Client agenda: requests to the vet, the month calendar and upcoming visits. */
export function AgendaPage() {
  const { firebaseUser, profile } = useAuth();
  const uid = firebaseUser?.uid ?? '';
  const confirm = useConfirm();
  const { clinicId, clinics } = useActiveClinic();
  const multiClinic = clinics.length > 1;
  const clinicName = (id: string | null | undefined) =>
    multiClinic ? (clinics.find((c) => c.id === id)?.name ?? null) : null;

  const eq = useMemo(() => (uid ? eventsQuery(uid) : null), [uid]);
  const { data: allEvents } = useCollection<CalendarEvent>(eq, mapEvent);
  // Legacy medication-type events are ignored; medications come from the pets.
  const events = useMemo(() => allEvents.filter((e) => e.type !== EventType.medication), [allEvents]);

  const pq = useMemo(() => (uid ? petsQuery(uid) : null), [uid]);
  const { data: pets } = useCollection<Pet>(pq, mapPet);
  const petName = useMemo(() => new Map(pets.map((p) => [p.id, p.name])), [pets]);

  const activeMeds = useAllMedications(uid).filter(isActive);
  const symptoms = useAllSymptoms(uid);
  const { requests: allRequests } = useRequests('petOwnerId', uid);
  // Requests from ALL the client's clinics — the agenda is merged; each card
  // gets a clinic chip when the client belongs to more than one clinic.
  const requests = allRequests;

  const today = startOfDay(new Date());
  const [month, setMonth] = useState(new Date(today.getFullYear(), today.getMonth(), 1));
  const [day, setDay] = useState(today);

  const [requestOpen, setRequestOpen] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [picking, setPicking] = useState<AddType | null>(null);
  const [form, setForm] = useState<{ type: AddType; petId?: string } | null>(null);
  const [editing, setEditing] = useState<CalendarEvent | null>(null);

  const byDay = useMemo(() => {
    const m = new Map<string, { events: CalendarEvent[]; symptoms: PetSymptom[] }>();
    const slot = (d: Date) => {
      const k = dayKey(d);
      return m.get(k) ?? m.set(k, { events: [], symptoms: [] }).get(k)!;
    };
    events.forEach((e) => slot(e.dateTime).events.push(e));
    symptoms.forEach((s) => slot(s.timestamp).symptoms.push(s));
    return m;
  }, [events, symptoms]);

  const selected = byDay.get(dayKey(day)) ?? { events: [], symptoms: [] };
  const selectedMeds = activeMeds.filter((m) => isDoseScheduledOnDate(m, day));

  // Pending requests, plus denied ones from the last 30 days. Confirmed requests
  // already appear as appointments in the calendar.
  const recentRequests = requests.filter(
    (r) =>
      r.status === AppointmentRequestStatus.pending ||
      (r.status === AppointmentRequestStatus.denied && Date.now() - r.updatedAt.getTime() < 30 * 86_400_000),
  );

  const run = (p: Promise<unknown>, ok?: string) =>
    p.then(() => ok && toast.success(ok)).catch((e) => toast.error(errorMessage(e)));

  const startAdd = (type: AddType) => {
    setAddOpen(false);
    if (type === 'reminder') return setForm({ type });
    if (pets.length === 0) return toast.message(t('agenda.addPetFirst'));
    if (pets.length === 1) return setForm({ type, petId: pets[0]!.id });
    setPicking(type);
  };

  const removeEvent = async (e: CalendarEvent) => {
    if (await confirm({ title: t('agenda.deleteTitle'), description: t('agenda.deleteItem', { name: `"${eventTitle(e.title)}"` }), confirmLabel: t('common.delete'), danger: true })) {
      void run(deleteEvent(uid, e.id), t('agenda.deleted'));
    }
  };

  const cancel = async (r: AppointmentRequest) => {
    if (
      await confirm({
        title: t('agenda.cancelRequest.title'),
        description: t('agenda.cancelRequest.body', { pet: r.petName }),
        confirmLabel: t('agenda.cancelRequest.confirm'),
        cancelLabel: t('common.keep'),
        danger: true,
      })
    ) {
      void run(cancelRequest(r.id), t('agenda.requestCancelled'));
    }
  };

  const marks = (d: Date, isSel: boolean) => {
    const slot = byDay.get(dayKey(d));
    const events = slot?.events ?? [];
    const colors = [
      ...events
        .filter((e) => e.type === EventType.appointment && !isCancelled(e))
        .map(() => 'bg-event-appointment'),
      ...(activeMeds.some((m) => isDoseScheduledOnDate(m, d)) ? ['bg-event-medication'] : []),
      ...(slot?.symptoms.map(() => 'bg-event-symptom') ?? []),
      ...events.filter((e) => e.type === EventType.note).map(() => 'bg-accent'),
    ];
    return <Dots colors={colors} selected={isSel} />;
  };

  const nothing = selectedMeds.length + selected.events.length + selected.symptoms.length === 0;

  return (
    <div>
      <PageHeader
        eyebrow={t('nav.agenda')}
        title={t('nav.agenda')}
        subtitle={t('agenda.subtitle')}
        actions={
          <>
            <Button variant="outline" onClick={() => setAddOpen(true)}>
              <Plus size={16} /> {t('agenda.add')}
            </Button>
            {clinicId && (
              <Button onClick={() => setRequestOpen(true)}>
                <CalendarClock size={16} /> {t('agenda.request')}
              </Button>
            )}
          </>
        }
      />

      {recentRequests.length > 0 && (
        <section className="mb-6">
          <h2 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            {t('agenda.requests')}
          </h2>
          <div className="space-y-2">
            {recentRequests.map((r) => (
              <RequestRow
                key={r.id}
                request={r}
                clinicName={clinicName(r.clinicId)}
                onCancel={() => void cancel(r)}
              />
            ))}
          </div>
        </section>
      )}

      <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <MonthGrid month={month} selected={day} onMonthChange={setMonth} onSelect={setDay} marks={marks} />

        <div className="space-y-6">
          <section>
            <h2 className="mb-3 font-display text-lg font-semibold text-foreground first-letter:uppercase">
              {dayHeadFmt.format(day)}
            </h2>
            {nothing ? (
              <EmptyState icon={<CalendarDays size={32} />} title={t('agenda.nothing.title')} description={t('agenda.nothing.body')} />
            ) : (
              <Card>
                <ul className="divide-y divide-border">
                  {selectedMeds.map((m) => (
                    <MedRow
                      key={m.id}
                      med={m}
                      day={day}
                      petName={petName.get(m.petId)}
                      onLog={() => {
                        const now = new Date();
                        const at = new Date(day);
                        at.setHours(now.getHours(), now.getMinutes());
                        return run(logDoseTaken(uid, m.petId, m.id, at), t('agenda.doseLogged'));
                      }}
                    />
                  ))}
                  {selected.events.map((e) => (
                    <EventRow
                      key={e.id}
                      event={e}
                      petName={e.petId ? petName.get(e.petId) : undefined}
                      clinicName={e.type === EventType.appointment ? clinicName(e.clinicId) : null}
                      onEdit={vetBooked(e) || isCancelled(e) ? undefined : () => setEditing(e)}
                      onDelete={vetBooked(e) ? undefined : () => void removeEvent(e)}
                      onToggle={
                        e.type === EventType.note
                          ? () => void run(setEventCompleted(uid, e.id, !e.isCompleted))
                          : undefined
                      }
                    />
                  ))}
                  {selected.symptoms.map((s) => (
                    <Row
                      key={s.id}
                      color="bg-event-symptom"
                      title={symptomLabel(s.type)}
                      meta={
                        <>
                          <MetaPiece icon={<Clock size={12} />}>{timeFmt.format(s.timestamp)}</MetaPiece>
                          {petName.get(s.petId) && (
                            <MetaPiece icon={<PawPrint size={12} />}>{petName.get(s.petId)}</MetaPiece>
                          )}
                        </>
                      }
                      extra={s.note}
                      actions={
                        <IconAction label={t('agenda.deleteSymptom')} danger onClick={() => void run(deleteSymptom(uid, s.petId, s.id))}>
                          <Trash2 size={15} />
                        </IconAction>
                      }
                    />
                  ))}
                </ul>
              </Card>
            )}
          </section>
        </div>
      </div>

      <Dialog open={addOpen} onClose={() => setAddOpen(false)} title={t('agenda.addToAgenda')}>
        <div className="grid gap-2">
          <Choice icon={<BellPlus size={18} />} label={t('agenda.add.reminder')} hint={t('agenda.add.reminderHint')} onClick={() => startAdd('reminder')} />
          <Choice icon={<Pill size={18} />} label={t('agenda.add.medication')} hint={t('agenda.add.medicationHint')} onClick={() => startAdd('medication')} />
          <Choice icon={<Activity size={18} />} label={t('agenda.add.symptom')} hint={t('agenda.add.symptomHint')} onClick={() => startAdd('symptom')} />
        </div>
      </Dialog>

      <PetPickerDialog
        open={picking !== null}
        onClose={() => setPicking(null)}
        pets={pets}
        onPick={(pet) => {
          if (picking) setForm({ type: picking, petId: pet.id });
          setPicking(null);
        }}
      />

      <EventFormDialog
        open={form?.type === 'reminder' || editing !== null}
        onClose={() => {
          setForm(null);
          setEditing(null);
        }}
        uid={uid}
        pets={pets}
        defaultDate={editing?.dateTime ?? day}
        existing={editing}
      />
      <MedicationFormDialog
        open={form?.type === 'medication'}
        onClose={() => setForm(null)}
        uid={uid}
        petId={form?.petId ?? ''}
      />
      <SymptomFormDialog
        open={form?.type === 'symptom'}
        onClose={() => setForm(null)}
        uid={uid}
        petId={form?.petId ?? ''}
        petName={form?.petId ? petName.get(form.petId) : undefined}
        defaultDate={day}
      />
      {clinicId && (
        <RequestFormDialog
          open={requestOpen}
          onClose={() => setRequestOpen(false)}
          clinicId={clinicId}
          petOwnerId={uid}
          petOwnerName={profile?.displayName?.trim() || profile?.email || ''}
          pets={pets}
        />
      )}
    </div>
  );
}

/* ------------------------------- pieces ------------------------------- */

function RequestRow({
  request: r,
  clinicName,
  onCancel,
}: {
  request: AppointmentRequest;
  clinicName?: string | null;
  onCancel: () => void;
}) {
  const status = REQUEST_STATUS[r.status];
  return (
    <Card className="p-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-center gap-2 text-sm font-medium text-foreground">
            <span className={cn('rounded-full px-2 py-0.5 text-xs font-semibold', status.classes)}>{status.label}</span>
            {clinicName && (
              <span className="rounded-full bg-secondary px-2 py-0.5 text-xs font-medium text-muted-foreground">
                {clinicName}
              </span>
            )}
            {r.petName}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            {r.status === AppointmentRequestStatus.confirmed && r.bookedDateTime
              ? t('agenda.bookedFor', { date: dateTimeFmt.format(r.bookedDateTime) })
              : `${preferredRange(r.preferredDateStart, r.preferredDateEnd)} · ${TIME_PREFERENCE_LABEL[r.timePreference]}`}
          </p>
          <p className="mt-1 whitespace-pre-wrap break-words text-sm text-foreground">{r.reason}</p>
          {r.responseMessage && (
            <p className="mt-2 flex items-start gap-1.5 rounded-(--radius-sm) bg-secondary p-2 text-xs text-muted-foreground">
              <MessageSquare size={13} className="mt-0.5 shrink-0" />
              <span className="whitespace-pre-wrap break-words">{r.responseMessage}</span>
            </p>
          )}
        </div>
        {r.status === AppointmentRequestStatus.pending && (
          <Button variant="ghost" className="h-8 px-3 text-xs" onClick={onCancel}>
            {t('common.cancel')}
          </Button>
        )}
      </div>
    </Card>
  );
}

function MedRow({ med, day, petName, onLog }: { med: Medication; day: Date; petName?: string; onLog: () => Promise<unknown> }) {
  const expected = dosesExpectedOnDate(med, day);
  const taken = dosesTakenOnDate(med, day);
  const done = expected > 0 && taken >= expected;
  const future = startOfDay(day).getTime() > startOfDay(new Date()).getTime();
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const log = async () => {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    try {
      await onLog();
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };
  return (
    <Row
      color="bg-event-medication"
      to={`/pets/${med.petId}/medicamentos/${med.id}`}
      title={med.name}
      meta={
        <>
          {petName && <MetaPiece icon={<PawPrint size={12} />}>{petName}</MetaPiece>}
          <MetaPiece icon={<Pill size={12} />}>{med.dosage}</MetaPiece>
        </>
      }
      actions={
        future ? undefined : (
          <>
            <span
              className="text-xs tabular-nums text-muted-foreground"
              aria-label={t('agenda.dosesTaken', { taken, expected })}
            >
              {taken}/{expected}
            </span>
            {done ? (
              <span className="inline-flex h-8 items-center gap-1 rounded-(--radius-pill) bg-success/10 px-3 text-xs font-medium text-success">
                <Check size={14} /> {t('agenda.done')}
              </span>
            ) : (
              <Button variant="outline" size="sm" loading={busy} onClick={() => void log()}>
                <Check size={14} /> {t('agenda.logDose')}
              </Button>
            )}
          </>
        )
      }
    />
  );
}

function EventRow({
  event: e,
  petName,
  clinicName,
  onEdit,
  onDelete,
  onToggle,
}: {
  event: CalendarEvent;
  petName?: string;
  /** Resolved clinic name, only when the client has ≥2 clinics. */
  clinicName?: string | null;
  onEdit?: () => void;
  onDelete?: () => void;
  onToggle?: () => void;
}) {
  const completed = e.type === EventType.note && e.isCompleted;
  const appt = e.type === EventType.appointment ? e : null;
  const cancelled = Boolean(appt?.cancelledAt);
  return (
    <Row
      color={appt ? 'bg-event-appointment' : 'bg-accent'}
      title={eventTitle(e.title)}
      strike={completed || cancelled}
      to={appt ? `/agenda/consultas/${e.id}` : undefined}
      meta={
        <>
          <MetaPiece icon={<Clock size={12} />}>{timeFmt.format(e.dateTime)}</MetaPiece>
          {petName && <MetaPiece icon={<PawPrint size={12} />}>{petName}</MetaPiece>}
          {appt?.bookedByVetId && (
            <MetaPiece icon={<Stethoscope size={12} />}>{appt.vetName || t('common.vet')}</MetaPiece>
          )}
          {appt?.bookedByVetId && clinicName && (
            <MetaPiece icon={<Building2 size={12} />}>{clinicName}</MetaPiece>
          )}
        </>
      }
      extra={
        cancelled ? (
          <span className="font-medium text-destructive">{t('agenda.cancelled')}{appt?.cancelReason ? ` — ${appt.cancelReason}` : ''}</span>
        ) : appt?.location ? (
          <span className="inline-flex items-center gap-1">
            <MapPin size={12} /> {appt.location}
          </span>
        ) : appt?.bookedByVetId ? (
          <span className="inline-flex items-center gap-1">
            <Stethoscope size={12} /> {t('agenda.bookedByVet')}
          </span>
        ) : null
      }
      actions={
        <>
          {onToggle && (
            <IconAction label={completed ? t('agenda.markTodo') : t('agenda.markDone')} onClick={onToggle} active={completed}>
              <Check size={15} />
            </IconAction>
          )}
          {onEdit && (
            <IconAction label={t('common.edit')} onClick={onEdit}>
              <Pencil size={15} />
            </IconAction>
          )}
          {onDelete && (
            <IconAction label={t('common.delete')} danger onClick={onDelete}>
              <Trash2 size={15} />
            </IconAction>
          )}
        </>
      }
    />
  );
}

function MetaPiece({ icon, children }: { icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <span className="inline-flex min-w-0 items-center gap-1">
      <span className="shrink-0" aria-hidden="true">{icon}</span>
      <span className="truncate">{children}</span>
    </span>
  );
}

export function Row({
  color,
  title,
  meta,
  extra,
  actions,
  strike,
  to,
}: {
  color: string;
  title: string;
  meta?: React.ReactNode;
  extra?: React.ReactNode;
  actions?: React.ReactNode;
  strike?: boolean;
  to?: string;
}) {
  const main = (
    <>
      <span className={cn('mt-1.5 h-2 w-2 shrink-0 rounded-full', color)} />
      <div className="min-w-0 flex-1">
        <p className={cn('line-clamp-2 break-words text-sm font-medium text-foreground', strike && 'line-through opacity-60')}>
          {title}
        </p>
        {meta && <p className="mt-0.5 flex min-w-0 items-center gap-x-3 text-xs text-muted-foreground">{meta}</p>}
        {extra && <p className="mt-0.5 line-clamp-1 text-xs text-muted-foreground">{extra}</p>}
      </div>
    </>
  );
  return (
    <li
      className={cn(
        'flex min-h-16 items-center gap-3 px-4 py-3',
        to && 'transition-colors duration-100 [@media(hover:hover)]:hover:bg-secondary/50',
      )}
    >
      {to ? (
        <Link
          to={to}
          className="flex min-w-0 flex-1 items-start gap-3 rounded-(--radius-sm) focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          {main}
        </Link>
      ) : (
        <div className="flex min-w-0 flex-1 items-start gap-3">{main}</div>
      )}
      {actions && <div className="flex shrink-0 items-center gap-1">{actions}</div>}
    </li>
  );
}

function IconAction({
  children,
  label,
  onClick,
  danger,
  active,
}: {
  children: React.ReactNode;
  label: string;
  onClick: () => void;
  danger?: boolean;
  active?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      className={cn(
        'grid h-9 w-9 place-items-center rounded-(--radius-sm) hover:bg-secondary',
        active ? 'text-primary' : 'text-muted-foreground',
        danger && 'hover:text-destructive',
      )}
    >
      {children}
    </button>
  );
}

function Choice({ icon, label, hint, onClick }: { icon: React.ReactNode; label: string; hint: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex items-center gap-3 rounded-(--radius-md) border border-border p-3 text-left transition-colors hover:bg-secondary"
    >
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-(--radius-md) bg-primary-light text-primary">
        {icon}
      </span>
      <span>
        <span className="block font-medium text-foreground">{label}</span>
        <span className="block text-xs text-muted-foreground">{hint}</span>
      </span>
    </button>
  );
}
