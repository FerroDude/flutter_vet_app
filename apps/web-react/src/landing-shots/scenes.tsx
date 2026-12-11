// One scene per URL hash for scripts/landing-shots.mjs. Real components are
// used wherever they're prop-driven; Firestore-bound pieces are copied JSX
// marked with the file they mirror.

import { useEffect, type ReactNode } from 'react';
import { MemoryRouter, Link } from 'react-router-dom';
import { toast } from 'sonner';
import {
  Bell,
  CalendarDays,
  ChevronRight,
  LayoutDashboard,
  MessageCircle,
  PawPrint,
  Plus,
  Stethoscope,
  Trash2,
  User,
} from 'lucide-react';
import { locale, t } from '@/i18n';
import { dateTimeFmt, dayHeadFmt, eventTitle, greeting } from '@/lib/format';
import { symptomLabel } from '@/lib/medText';
import { showAlert } from '@/features/chat/incomingMessage';
import { AppLayout, type NavItem } from '@/app/AppLayout';
import { MedicationCard } from '@/features/medications/MedicationCard';
import { MessageBubble } from '@/features/chat/MessageBubble';
import { ListRow } from '@/features/pets/PetDetailPage';
import { Card, CardBody } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { PetAvatar } from '@/components/ui/PetAvatar';
import {
  appointment,
  chatMessages,
  CLINIC_NAME,
  medication,
  NOW,
  OWNER_NAME,
  OWNER_UID,
  pet,
  petSpecies,
  symptom,
  vetNote,
} from './mock';

const noop = () => {};

/* ---------------------------------- hero ---------------------------------- */

// AppLayout is prop-driven, so it's used as-is (no clinicSwitcher → the shell's
// plain clinic-name fallback, exactly what a logo-less clinic shows).
function HeroScene() {
  const nav: NavItem[] = [
    { to: '/', label: t('nav.dashboard'), icon: LayoutDashboard, end: true },
    { to: '/pets', label: t('nav.pets'), icon: PawPrint },
    { to: '/agenda', label: t('nav.agenda'), icon: CalendarDays },
    { to: '/chat', label: t('nav.chat'), icon: MessageCircle },
    { to: '/profile', label: t('nav.profile'), icon: User },
  ];
  return (
    <MemoryRouter initialEntries={['/']}>
      <AppLayout
        clinic={{ name: CLINIC_NAME, logoWideUrl: null }}
        nav={nav}
        userName={OWNER_NAME}
        userSubtitle={t('common.client')}
        onSignOut={noop}
      >
        <DashboardMock />
      </AppLayout>
    </MemoryRouter>
  );
}

// Mirrors ClientDashboard.tsx (main render): no pending links, no unread
// banner, no found alerts; one upcoming appointment and one active med.
function DashboardMock() {
  const firstName = OWNER_NAME.split(' ')[0];
  return (
    <div className="space-y-10">
      <SectionHeader
        as="h1"
        eyebrow={dayHeadFmt.format(NOW)}
        title={`${greeting(NOW)}, ${firstName}`}
      />

      <section>
        <SectionHeader
          className="mb-4"
          eyebrow={t('common.agenda')}
          title={t('dashboard.upcoming')}
          action={
            <Button variant="ghost" onClick={noop}>
              {t('dashboard.viewAgenda')}
            </Button>
          }
        />
        <div className="space-y-2">
          <Link to="/agenda" className="block">
            <Card className="flex items-center gap-3 p-3 transition-colors hover:bg-secondary">
              <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-event-appointment" />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium text-foreground">
                  {eventTitle(appointment.title)}
                </span>
                <span className="block truncate text-xs text-muted-foreground">
                  {[dateTimeFmt.format(appointment.dateTime), pet.name, appointment.location]
                    .filter(Boolean)
                    .join(' · ')}
                </span>
              </span>
              <ChevronRight size={16} className="shrink-0 text-muted-foreground" />
            </Card>
          </Link>
        </div>
      </section>

      <section>
        <SectionHeader
          className="mb-4"
          eyebrow={t('dashboard.plan')}
          title={t('dashboard.activeMeds')}
        />
        <div className="space-y-3">
          <MedicationCard
            med={medication}
            petName={pet.name}
            onLogDose={noop}
            onUndo={noop}
            onEdit={noop}
            onDelete={noop}
            onSetStatus={noop}
            onHistory={noop}
          />
        </div>
      </section>

      <section>
        <SectionHeader className="mb-4" eyebrow={t('common.agenda')} title={t('common.today')} />
        <Card className="flex items-center gap-3 p-4">
          <CalendarDays size={20} className="text-muted-foreground" />
          <p className="text-sm text-muted-foreground">{t('dashboard.nothingToday')}</p>
        </Card>
      </section>
    </div>
  );
}

/* ---------------------------------- dose ---------------------------------- */

// Real MedicationCard + the real sonner success toast fired on logDoseTaken
// (ClientDashboard/PetDetailPage use toast.success(t('agenda.doseLogged'))).
// mt pushes the card just under the top-center toast for the capture.
function DoseScene() {
  useEffect(() => {
    const id = setTimeout(() => toast.success(t('agenda.doseLogged')), 60);
    return () => clearTimeout(id);
  }, []);
  return (
    <div id="shot" className="mt-[92px] w-[380px] bg-background p-3">
      <MedicationCard
        med={medication}
        onLogDose={noop}
        onUndo={noop}
        onEdit={noop}
        onDelete={noop}
        onSetStatus={noop}
        onHistory={noop}
      />
    </div>
  );
}

/* --------------------------------- symptom -------------------------------- */

// Mirrors PetDetailPage.tsx: the 'Sintomas' Section (local `Section` helper,
// h2 + outline 'Registar' button) and the Card>ul>ListRow the owner sees
// (including the delete IconBtn).
function SymptomScene() {
  return (
    <div id="shot" className="w-[360px] bg-background p-3">
      <section>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-xl font-bold text-foreground">
            {t('pets.symptoms')}
          </h2>
          <Button variant="outline" onClick={noop}>
            <Plus size={16} /> {t('pets.log')}
          </Button>
        </div>
        <Card>
          <ul className="divide-y divide-border">
            <ListRow
              dot="bg-event-symptom"
              title={symptomLabel(symptom.type)}
              meta={dateTimeFmt.format(symptom.timestamp)}
              note={symptom.note}
              actions={
                <button
                  type="button"
                  aria-label={t('agenda.deleteSymptom')}
                  className="rounded-(--radius-sm) p-1.5 text-muted-foreground hover:bg-secondary hover:text-destructive"
                >
                  <Trash2 size={15} />
                </button>
              }
            />
          </ul>
        </Card>
      </section>
    </div>
  );
}

/* ---------------------------------- chat ----------------------------------- */

// Mirrors Conversation.tsx's message list area (bg-secondary/40 px-5 py-4) with
// the two real MessageBubbles — own solid teal + tail + time/ticks, clinic
// white card bubble.
function ChatScene() {
  return (
    <div id="shot" className="w-[360px] bg-background p-3">
      <div className="bg-secondary/40 px-5 py-4">
        {chatMessages.map((m, i) => (
          <MessageBubble
            key={m.id}
            message={m}
            mine={m.senderId === OWNER_UID}
            uid={OWNER_UID}
            groupStart
            className={i === 0 ? '' : 'mt-4'}
            onReply={noop}
            onCopy={noop}
            onReact={noop}
            onDelete={noop}
            onJumpToReply={noop}
          />
        ))}
      </div>
    </div>
  );
}

/* -------------------------------- confirmed -------------------------------- */

// Mirrors ConfirmedRequestToast.tsx: description built exactly as it builds it
// for a single-clinic client (no clinic name — clinics.length is 1).
function ConfirmedScene() {
  useEffect(() => {
    const description = [pet.name, dateTimeFmt.format(appointment.dateTime)]
      .filter(Boolean)
      .join(' · ');
    const id = setTimeout(
      () =>
        showAlert({
          id: 'confirm-shot',
          title: t('requests.confirmToast'),
          description,
          open: noop,
        }),
      60,
    );
    return () => clearTimeout(id);
  }, []);
  return <div id="shot" />;
}

/* ---------------------------------- note ----------------------------------- */

// noteFmt identical to PrivateNotesCard.tsx (module-level Intl on the locale).
const noteFmt = new Intl.DateTimeFormat(locale, {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

// Mirrors PrivateNotesCard.tsx's readOnly (owner) branch: stethoscope +
// notes.fromVet, one <li> per note with the createdAt line.
function NoteScene() {
  return (
    <div id="shot" className="w-[360px] bg-background p-3">
      <Card className="mb-6">
        <CardBody className="space-y-4">
          <div>
            <p className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
              <Stethoscope size={14} /> {t('notes.fromVet')}
            </p>
          </div>
          <ul className="divide-y divide-border rounded-(--radius-md) border border-border">
            <li className="p-3">
              <div className="flex items-start gap-3">
                <div className="min-w-0 flex-1">
                  <p className="whitespace-pre-wrap break-words text-sm text-foreground">
                    {vetNote.text}
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {noteFmt.format(vetNote.createdAt)}
                  </p>
                </div>
              </div>
            </li>
          </ul>
        </CardBody>
      </Card>
    </div>
  );
}

/* ----------------------------------- tag ----------------------------------- */

// Mirrors PetTagPage.tsx's public card with tag.showContact === false and
// FoundForm's closed state (outline 'Avisar o dono' + Bell). Card only — the
// page's gradient/logo/sign-in link are excluded.
function TagScene() {
  const tag = {
    petName: pet.name,
    species: petSpecies,
    breed: 'Beagle',
    microchip: '941000024680517',
  };
  return (
    <div id="shot" className="w-[360px] bg-background p-3">
      <div className="w-full max-w-md rounded-(--radius-lg) border border-border bg-card p-6 text-center shadow-(--shadow-md)">
        <PetAvatar pet={pet} size={104} className="mx-auto" />
        <h1 className="mt-4 break-words font-display text-2xl font-bold text-foreground">
          {t('tag.hello', { name: tag.petName })}
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {[tag.species, tag.breed].filter(Boolean).join(' · ')}
        </p>
        <p className="mt-1 text-sm text-muted-foreground">
          {t('tag.microchip', { chip: tag.microchip })}
        </p>
        <p className="mt-4 text-sm text-muted-foreground">{t('tag.found')}</p>
        <div className="mt-6 border-t border-border pt-5 text-left">
          <h2 className="text-center text-sm font-semibold text-foreground">
            {t('tag.foundHeading')}
          </h2>
          <Button variant="outline" className="mt-3 w-full" onClick={noop}>
            <Bell size={16} /> {t('tag.alert')}
          </Button>
        </div>
      </div>
    </div>
  );
}

/* --------------------------------- router ---------------------------------- */

const SCENES: Record<string, () => ReactNode> = {
  hero: HeroScene,
  dose: DoseScene,
  symptom: SymptomScene,
  chat: ChatScene,
  confirmed: ConfirmedScene,
  note: NoteScene,
  tag: TagScene,
};

export function Scene({ name }: { name: string }) {
  const Cmp = SCENES[name] ?? HeroScene;
  return <Cmp />;
}
