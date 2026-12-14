import { useMemo, useRef, useState, type ReactNode } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { toast } from 'sonner';
import { ArrowLeft, Check, MoreVertical, PawPrint, Pencil, Pill, Trash2, Undo2 } from 'lucide-react';
import {
  type Medication,
  MedicationFrequency,
  MedicationStatus,
  allDosesTakenToday,
  calculatedEndDate,
  daysRemaining,
  dosesExpectedToday,
  dosesPerDay,
  dosesTakenToday,
  isActive,
  progress,
} from '@vetplus/shared';
import { useAuth } from '@/auth/AuthProvider';
import { useDoc } from '@/lib/useFirestore';
import { petDoc, mapPet, type Pet } from '@/lib/petService';
import {
  medDoc,
  mapMedication,
  deleteMedication,
  setMedicationStatus,
  setDoseSlots,
  logDoseTaken,
  undoLastDose,
} from '@/lib/medicationService';
import { dateTimeFmt, errorMessage, longDateFmt, timeFmt } from '@/lib/format';
import { doseStatusText, frequencyText, nextDoseText } from '@/lib/medText';
import { t } from '@/i18n';
import { cn } from '@/lib/cn';
import { PageSpinner } from '@/components/Spinner';
import { Card, CardBody } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { Menu } from '@/components/ui/Menu';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { useConfirm } from '@/components/ui/Confirm';
import { statusKey } from './MedicationCard';
import { MedicationFormDialog } from './MedicationFormDialog';
import { DoseHistoryGrid } from './DoseHistoryGrid';
import { useDoseHistoryEdit } from './useDoseHistoryEdit';

/** One medication's page. Clients open /pets/:petId/medicamentos/:medId; the vet
 *  opens the client's med at /clients/:ownerId/pets/:petId/medicamentos/:medId. */
export function MedicationPage() {
  const { petId = '', medId = '', ownerId } = useParams<{ petId: string; medId: string; ownerId?: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  const confirm = useConfirm();
  const { firebaseUser, role } = useAuth();
  const isVetView = role === 'vet' && Boolean(ownerId);
  const uid = (isVetView ? ownerId : firebaseUser?.uid) ?? '';
  const petPath = isVetView ? `/clients/${ownerId}/pets/${petId}` : `/pets/${petId}`;

  const ref = useMemo(() => (uid && petId && medId ? medDoc(uid, petId, medId) : null), [uid, petId, medId]);
  const { data: med, loading } = useDoc<Medication>(ref, mapMedication);
  const petRef = useMemo(() => (uid && petId ? petDoc(uid, petId) : null), [uid, petId]);
  const { data: pet } = useDoc<Pet>(petRef, mapPet);

  const [editOpen, setEditOpen] = useState(false);

  if (loading) return <PageSpinner />;
  if (!med) {
    return (
      <EmptyState
        icon={<Pill size={40} />}
        title={t('errors.medNotFound')}
        action={<Button onClick={() => navigate(petPath)}>{t('common.back')}</Button>}
      />
    );
  }

  const run = (p: Promise<unknown>, ok?: string) =>
    p.then(() => ok && toast.success(ok)).catch((e) => toast.error(errorMessage(e)));

  const remove = async () => {
    if (await confirm({ title: t('agenda.deleteTitle'), description: t('agenda.deleteItemNoUndo', { name: `"${med.name}"` }), confirmLabel: t('common.delete'), danger: true })) {
      try {
        await deleteMedication(uid, petId, med.id);
        toast.success(t('agenda.deleted'));
        navigate(petPath, { replace: true });
      } catch (e) {
        toast.error(errorMessage(e));
      }
    }
  };

  return (
    <>
      <MedicationView
        med={med}
        petName={pet?.name}
        petPath={petPath}
        onBack={() => (location.key !== 'default' ? navigate(-1) : navigate(petPath))}
        onEdit={() => setEditOpen(true)}
        onLog={() => run(logDoseTaken(uid, petId, med.id, new Date()), t('agenda.doseLogged'))}
        onUndo={() =>
          undoLastDose(uid, petId, med.id)
            .then((ok) => toast[ok ? 'success' : 'message'](ok ? t('pets.lastDoseUndone') : t('pets.noDoseToUndo')))
            .catch((e) => toast.error(errorMessage(e)))
        }
        onSetStatus={(s) => run(setMedicationStatus(uid, petId, med.id, s))}
        onDelete={remove}
        onSaveHistory={(changes) => setDoseSlots(uid, petId, med.id, changes)}
      />
      <MedicationFormDialog
        open={editOpen}
        onClose={() => setEditOpen(false)}
        uid={uid}
        petId={petId}
        existing={med}
      />
    </>
  );
}

const sortTimes = (times: Medication['doseTimes']) =>
  [...times].sort((a, b) => a.hour * 60 + a.minute - (b.hour * 60 + b.minute));

const hhmm = (time: { hour: number; minute: number }) =>
  timeFmt.format(new Date(2000, 0, 1, time.hour, time.minute));

/** Prop-driven medication view (no data hooks) — also used by landing shots. */
export function MedicationView({
  med,
  petName,
  petPath,
  onBack,
  onEdit,
  onLog,
  onUndo,
  onSetStatus,
  onDelete,
  onSaveHistory,
}: {
  med: Medication;
  petName?: string;
  petPath: string;
  onBack: () => void;
  onEdit: () => void;
  onLog: () => Promise<unknown>;
  onUndo: () => Promise<unknown>;
  onSetStatus: (s: MedicationStatus) => Promise<unknown>;
  onDelete: () => Promise<unknown>;
  onSaveHistory: (changes: { at: Date; taken: boolean }[]) => Promise<void>;
}) {
  const active = isActive(med);
  const p = progress(med);
  const remaining = daysRemaining(med);
  const end = calculatedEndDate(med);
  const takenToday = dosesTakenToday(med);
  const history = useDoseHistoryEdit(med, onSaveHistory);

  const todayTimes = useMemo(() => {
    if (med.frequency === MedicationFrequency.asNeeded) return [];
    if (med.frequency === MedicationFrequency.weekly && dosesExpectedToday(med) === 0) return [];
    return sortTimes(med.doseTimes).slice(0, dosesPerDay(med.frequency));
  }, [med]);

  const recentLogs = useMemo(
    () =>
      med.doseHistory
        .filter((d) => d.takenAt != null)
        .sort((a, b) => b.takenAt!.getTime() - a.takenAt!.getTime())
        .slice(0, 10),
    [med.doseHistory],
  );

  const [acting, setActing] = useState<'log' | 'undo' | null>(null);
  const actingRef = useRef(false);
  const act = async (kind: 'log' | 'undo', run: () => Promise<unknown>) => {
    if (actingRef.current) return;
    actingRef.current = true;
    setActing(kind);
    try {
      await run();
    } finally {
      actingRef.current = false;
      setActing(null);
    }
  };

  return (
    <div className="mx-auto max-w-2xl">
      <button
        type="button"
        onClick={onBack}
        className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft size={16} /> {t('common.back')}
      </button>

      <div className="space-y-8">
        <div className="flex items-start gap-4">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-(--radius-md) bg-primary-light text-primary">
            <Pill size={20} />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <h1 className="display-title break-words font-display text-[1.75rem] font-medium text-foreground sm:text-[2rem]">
                {med.name}
              </h1>
              <span
                className={cn(
                  'inline-flex items-center rounded-(--radius-pill) px-2 py-0.5 text-xs font-medium',
                  active ? 'bg-primary-light text-primary' : 'bg-secondary text-muted-foreground',
                )}
              >
                {t(statusKey[med.status])}
              </span>
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
              <span className="text-muted-foreground">{med.dosage}</span>
              {petName && (
                <Link
                  to={petPath}
                  className="inline-flex items-center gap-1 rounded-(--radius-sm) font-medium text-primary hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                >
                  <PawPrint size={14} /> {petName}
                </Link>
              )}
            </div>
          </div>
          <div className="ml-auto flex shrink-0 items-center gap-2">
            <Button variant="outline" size="sm" onClick={onEdit}>
              <Pencil size={14} /> {t('common.edit')}
            </Button>
            <Menu
              label={t('meds.options')}
              trigger={<MoreVertical size={16} />}
              items={[
                active
                  ? { label: t('meds.pause'), onClick: () => void onSetStatus(MedicationStatus.paused) }
                  : { label: t('meds.resume'), onClick: () => void onSetStatus(MedicationStatus.active) },
                { label: t('meds.markCompleted'), onClick: () => void onSetStatus(MedicationStatus.completed) },
                { label: t('common.delete'), icon: <Trash2 size={14} />, danger: true, onClick: () => void onDelete() },
              ]}
            />
          </div>
        </div>

        {active && (
          <Card>
            <CardBody>
              <div className="flex items-baseline gap-2">
                <p className="text-sm font-medium text-foreground">{doseStatusText(med)}</p>
                {nextDoseText(med) && (
                  <p className="ml-auto text-xs tabular-nums text-muted-foreground">{nextDoseText(med)}</p>
                )}
              </div>
              {todayTimes.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-2">
                  {todayTimes.map((time, i) => (
                    <span
                      key={`${time.hour}:${time.minute}`}
                      className={cn(
                        'inline-flex items-center gap-1 rounded-(--radius-pill) px-2.5 py-1 text-xs font-medium tabular-nums',
                        i < takenToday ? 'bg-primary-light text-primary' : 'bg-secondary text-muted-foreground',
                      )}
                    >
                      {i < takenToday && <Check size={12} />}
                      {hhmm(time)}
                    </span>
                  ))}
                </div>
              )}
              {p != null && (
                <div className="mt-3">
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-secondary">
                    <div
                      className="h-full rounded-full bg-primary transition-[width]"
                      style={{ width: `${Math.round(p * 100)}%` }}
                    />
                  </div>
                  <div className="mt-1 flex justify-between text-[11px] tabular-nums text-muted-foreground">
                    <span>{Math.round(p * 100)}%</span>
                    {remaining != null && (
                      <span>{t(remaining === 1 ? 'meds.day.one' : 'meds.day.other', { count: remaining })}</span>
                    )}
                  </div>
                </div>
              )}
              <div className="mt-4 flex flex-wrap items-center gap-2">
                <Button
                  disabled={allDosesTakenToday(med) || acting !== null}
                  loading={acting === 'log'}
                  onClick={() => void act('log', onLog)}
                >
                  <Check size={16} /> {t('meds.logDose')}
                </Button>
                <Button
                  variant="ghost"
                  disabled={acting !== null}
                  loading={acting === 'undo'}
                  onClick={() => void act('undo', onUndo)}
                >
                  <Undo2 size={16} /> {t('common.undo')}
                </Button>
              </div>
            </CardBody>
          </Card>
        )}

        <section>
          <SectionHeader as="h2" title={t('meds.details')} className="mb-3" />
          <Card>
            <CardBody>
              <dl className="grid grid-cols-1 gap-x-8 gap-y-3 sm:grid-cols-2">
                <Detail label={t('meds.dose')} value={med.dosage} />
                <Detail label={t('meds.frequency')} value={frequencyText(med.frequency)} />
                {med.frequency !== MedicationFrequency.asNeeded && (
                  <Detail
                    label={t('meds.doseTimes')}
                    value={<span className="tabular-nums">{sortTimes(med.doseTimes).map(hhmm).join(', ')}</span>}
                  />
                )}
                <Detail
                  label={t('meds.startDate')}
                  value={<span className="tabular-nums">{longDateFmt.format(med.startDate)}</span>}
                />
                <Detail
                  label={t('meds.duration')}
                  value={
                    end == null
                      ? t('meds.ongoing')
                      : med.totalDays != null
                        ? `${t(med.totalDays === 1 ? 'meds.day.one' : 'meds.day.other', { count: med.totalDays })}, ${t('meds.until', { date: longDateFmt.format(end) })}`
                        : t('meds.until', { date: longDateFmt.format(end) })
                  }
                />
                {med.prescribedByVetName && <Detail label={t('meds.prescribedBy')} value={med.prescribedByVetName} />}
              </dl>
              {med.instructions && (
                <div className="mt-4 border-t border-border pt-4">
                  <Detail label={t('meds.instructionsLabel')} value={med.instructions} />
                </div>
              )}
            </CardBody>
          </Card>
        </section>

        <section>
          <SectionHeader as="h2" title={t('meds.history')} className="mb-3" />
          {med.trackDoses && med.frequency !== MedicationFrequency.asNeeded ? (
            <Card>
              <CardBody>
                <p className="mb-3 text-sm text-muted-foreground">{t('meds.historyNote')}</p>
                <DoseHistoryGrid slots={history.slots} checked={history.checked} onChange={history.setChecked} />
                <div className="mt-3 flex justify-end">
                  <Button
                    size="sm"
                    disabled={!history.dirty}
                    loading={history.saving}
                    onClick={() => void history.save()}
                  >
                    {t('common.save')}
                  </Button>
                </div>
              </CardBody>
            </Card>
          ) : (
            <Card>
              {recentLogs.length === 0 ? (
                <p className="px-4 py-3 text-sm text-muted-foreground">{t('meds.noLogs')}</p>
              ) : (
                <ul className="divide-y divide-border">
                  {recentLogs.map((d) => (
                    <li key={d.id} className="px-4 py-3 text-sm tabular-nums text-foreground">
                      {dateTimeFmt.format(d.takenAt!)}
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          )}
        </section>
      </div>
    </div>
  );
}

function Detail({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div>
      <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{label}</dt>
      <dd className="mt-0.5 whitespace-pre-wrap break-words text-sm text-foreground">{value}</dd>
    </div>
  );
}
