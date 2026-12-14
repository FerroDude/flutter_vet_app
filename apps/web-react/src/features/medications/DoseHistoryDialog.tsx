import { type Medication } from '@vetplus/shared';
import { setDoseSlots } from '@/lib/medicationService';
import { t } from '@/i18n';
import { Dialog } from '@/components/ui/Dialog';
import { Button } from '@/components/ui/Button';
import { DoseHistoryGrid } from './DoseHistoryGrid';
import { useDoseHistoryEdit } from './useDoseHistoryEdit';

/** Edit which past scheduled doses were given (up to 60 days back). */
export function DoseHistoryDialog({
  open,
  onClose,
  uid,
  petId,
  med,
}: {
  open: boolean;
  onClose: () => void;
  uid: string;
  petId: string;
  med: Medication;
}) {
  const { slots, checked, setChecked, saving, save } = useDoseHistoryEdit(med, (changes) =>
    setDoseSlots(uid, petId, med.id, changes),
  );

  return (
    <Dialog
      open={open}
      onClose={() => (saving ? undefined : onClose())}
      title={t('meds.history')}
      description={t('meds.historyNote')}
      className="max-w-md"
      footer={
        <>
          <Button variant="outline" disabled={saving} onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button loading={saving} onClick={() => void save().then((ok) => ok && onClose())}>
            {t('common.save')}
          </Button>
        </>
      }
    >
      <DoseHistoryGrid slots={slots} checked={checked} onChange={setChecked} />
    </Dialog>
  );
}
