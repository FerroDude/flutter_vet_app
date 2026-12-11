// Mock data for the landing-shots harness. Everything the app renders through
// t() comes from the active language; only user-entered data differs per lang.

import {
  MedicationFrequency,
  MedicationStatus,
  MessageStatus,
  MessageType,
  type ChatMessage,
  type DoseLog,
  type Medication,
  type PetSymptom,
} from '@vetplus/shared';
import { lang } from '@/i18n';

/** Frozen capture time: 2026-12-11 15:30 Europe/Lisbon (== the capture script's
 *  Playwright clock). All derived text is computed off this instant. */
export const NOW = new Date(2026, 11, 11, 15, 30, 0);

const en = lang === 'en';

export const OWNER_UID = 'u-ana';
export const OWNER_NAME = 'Ana Costa';
export const CLINIC_ID = 'c-yoshi';
export const CLINIC_NAME = 'Yoshi Vet Care';
export const PET_ID = 'p-bolota';

export const petSpecies = en ? 'Dog' : 'Cão';
export const pet = { name: 'Bolota', photoUrl: null };

export const appointment = {
  id: 'ev-vacina',
  title: en ? 'Yearly vaccine' : 'Vacina anual',
  dateTime: new Date(2027, 0, 14, 10, 30, 0),
  petId: PET_ID,
  location: CLINIC_NAME,
};

/** Every due slot from 2026-12-01 to NOW taken (+2 min), i.e. a real-history
 *  Apoquel course — the card shows "1 de 2 tomadas hoje" and next dose 20:00. */
function buildDoseHistory(): DoseLog[] {
  const logs: DoseLog[] = [];
  const times = [
    { hour: 8, minute: 0 },
    { hour: 20, minute: 0 },
  ];
  for (let day = 1; day <= 11; day++) {
    for (const time of times) {
      const at = new Date(2026, 11, day, time.hour, time.minute);
      if (at.getTime() > NOW.getTime()) continue;
      logs.push({
        id: `dose-${day}-${time.hour}`,
        scheduledTime: at,
        takenAt: new Date(at.getTime() + 2 * 60_000),
        skipped: false,
        notes: null,
      });
    }
  }
  return logs;
}

/** Mirrors what MedicationFormDialog writes: endDate stays null, the course
 *  length goes on totalDays (28 days = 2026-12-01 → 2026-12-28). */
export const medication: Medication = {
  id: 'm-apoquel',
  petId: PET_ID,
  ownerId: OWNER_UID,
  name: 'Apoquel',
  dosage: '16 mg',
  instructions: null,
  frequency: MedicationFrequency.twiceDaily,
  doseTimes: [
    { hour: 8, minute: 0 },
    { hour: 20, minute: 0 },
  ],
  startDate: new Date(2026, 11, 1),
  endDate: null,
  totalDays: 28,
  status: MedicationStatus.active,
  trackDoses: true,
  doseHistory: buildDoseHistory(),
  remindersEnabled: true,
  createdAt: new Date(2026, 11, 1, 9, 0, 0),
  updatedAt: NOW,
  prescribedByVetId: null,
  prescribedByVetName: null,
};

export const symptom: PetSymptom = {
  id: 's-itch',
  ownerId: OWNER_UID,
  petId: PET_ID,
  type: 'itching',
  timestamp: new Date(2026, 11, 11, 10, 15, 0),
  note: en
    ? 'Left ear. Scratches more after walks.'
    : 'Orelha esquerda. Coça-se mais depois do passeio.',
  createdAt: new Date(2026, 11, 11, 10, 16, 0),
};

export const chatMessages: ChatMessage[] = [
  {
    id: 'msg-1',
    chatId: 'room-1',
    senderId: OWNER_UID,
    senderName: OWNER_NAME,
    senderRole: 'pet_owner',
    content: en
      ? 'Can I give the tablet with food?'
      : 'Posso dar o comprimido com comida?',
    type: MessageType.text,
    status: MessageStatus.read,
    timestamp: new Date(2026, 11, 11, 12, 40, 0),
    isDeleted: false,
  },
  {
    id: 'msg-2',
    chatId: 'room-1',
    senderId: 'v-marta',
    senderName: en ? 'Dr. Marta' : 'Dra. Marta',
    senderRole: 'vet',
    content: en
      ? 'Yes, you can. It even helps with nausea.'
      : 'Pode, sim. Até ajuda a não enjoar.',
    type: MessageType.text,
    status: MessageStatus.read,
    timestamp: new Date(2026, 11, 11, 12, 52, 0),
    isDeleted: false,
  },
];

export const vetNote = {
  id: 'n-1',
  clinicId: CLINIC_ID,
  text: en
    ? 'Diet food for 6 weeks. Repeat blood tests in March.'
    : 'Ração de dieta durante 6 semanas. Repetir análises em março.',
  createdAt: new Date(2026, 11, 11, 18, 20, 0),
};
