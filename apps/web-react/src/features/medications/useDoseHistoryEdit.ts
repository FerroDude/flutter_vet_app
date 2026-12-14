import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { type Medication, matchDoseLogs, pastDoseSlots } from '@vetplus/shared';
import { errorMessage } from '@/lib/format';
import { t } from '@/i18n';

/** Tick/untick state + save for the dose-history editor (dialog and med page). */
export function useDoseHistoryEdit(
  med: Medication,
  persist: (changes: { at: Date; taken: boolean }[]) => Promise<void>,
) {
  const slots = useMemo(() => pastDoseSlots(med), [med]);
  const initial = useMemo(() => new Set(matchDoseLogs(med, slots).keys()), [med, slots]);
  const [checked, setChecked] = useState<Set<string>>(initial);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setChecked(new Set(matchDoseLogs(med, slots).keys()));
  }, [med, slots]);

  const dirty = slots.some((s) => checked.has(s.key) !== initial.has(s.key));

  const save = async (): Promise<boolean> => {
    const changes = slots
      .filter((s) => checked.has(s.key) !== initial.has(s.key))
      .map((s) => ({ at: s.at, taken: checked.has(s.key) }));
    setSaving(true);
    try {
      await persist(changes);
      toast.success(t('meds.historySaved'));
      return true;
    } catch (e) {
      toast.error(errorMessage(e, t('meds.saveFailed')));
      return false;
    } finally {
      setSaving(false);
    }
  };

  return { slots, checked, setChecked, dirty, saving, save };
}
