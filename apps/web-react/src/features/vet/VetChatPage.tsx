import { useMemo, useState } from 'react';
import { ArrowLeft, Inbox, Search } from 'lucide-react';
import { useAuth } from '@/auth/AuthProvider';
import { useActiveClinic } from '@/app/ClinicProvider';
import { useClinicRooms } from '@/lib/chatService';
import { useClients } from '@/lib/useClients';
import { matchesQuery } from '@/lib/textMatch';
import { cn } from '@/lib/cn';
import { Conversation } from '@/features/chat/Conversation';
import { RoomListItem } from '@/features/chat/RoomListItem';
import { useSelectedChatRoom } from '@/features/chat/useSelectedChatRoom';
import { CHAT_PAGE_HEIGHT } from '@/features/chat/chatLayout';
import { t } from '@/i18n';

/** Vet chat: list of client conversations + the open one. */
export function VetChatPage() {
  const { firebaseUser } = useAuth();
  const uid = firebaseUser?.uid ?? '';
  const { clinicId } = useActiveClinic();
  const { mine: rooms, pool } = useClinicRooms(clinicId, uid);
  const { clients } = useClients(clinicId);
  const [selectedId, setSelectedId] = useSelectedChatRoom();
  const [search, setSearch] = useState('');

  // Prefer the live displayName over the name stored on the room.
  const nameOf = useMemo(() => {
    const byId = new Map(clients.map((c) => [c.id, c.displayName?.trim() || '']));
    return (petOwnerId: string, fallback: string) => byId.get(petOwnerId) || fallback;
  }, [clients]);

  const shown = useMemo(
    () => rooms.filter((r) => matchesQuery(search, nameOf(r.petOwnerId, r.petOwnerName))),
    [rooms, search, nameOf],
  );

  return (
    <div className={CHAT_PAGE_HEIGHT}>
      <div className="flex min-h-0 flex-1 overflow-hidden rounded-(--radius-lg) border border-border bg-card">
        <aside
          className={cn(
            'w-full shrink-0 overflow-y-auto border-border md:block md:w-80 md:border-r',
            selectedId ? 'hidden' : 'block',
          )}
        >
          <p className="px-4 pb-1 pt-4 font-display text-lg font-bold text-foreground">{t('chat.rooms')}</p>
          {rooms.length > 0 && (
            <div className="relative px-4 pb-2">
              <Search
                size={15}
                className="pointer-events-none absolute left-7 top-1/2 -translate-y-[70%] text-muted-foreground"
              />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t('chat.searchName')}
                aria-label={t('chat.searchName')}
                className="h-10 w-full rounded-(--radius-md) border border-input bg-card pl-8 pr-3 text-sm text-foreground focus-visible:border-ring focus-visible:outline-1 focus-visible:outline-offset-0 focus-visible:outline-ring"
              />
            </div>
          )}
          {pool.length > 0 && (
            <>
              <p className="px-4 pb-1 pt-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                {t('chat.unassigned')}
              </p>
              <ul className="divide-y divide-border">
                {pool.map((r) => (
                  <li key={r.id}>
                    <RoomListItem
                      title={nameOf(r.petOwnerId, r.petOwnerName) || t('common.client')}
                      preview={`${t('chat.anyVet')} · ${r.lastMessage?.content || t('chat.noMessages')}`}
                      unread={r.unreadCounts.pool ?? 0}
                      selected={r.id === selectedId}
                      avatarLetter={(nameOf(r.petOwnerId, r.petOwnerName) || '?')
                        .charAt(0)
                        .toUpperCase()}
                      avatarTone="muted"
                      onClick={() => setSelectedId(r.id)}
                    />
                  </li>
                ))}
              </ul>
            </>
          )}
          {rooms.length === 0 && pool.length === 0 ? (
            <p className="p-6 text-center text-sm text-muted-foreground">
              {t('chat.noRooms')}
            </p>
          ) : shown.length === 0 ? (
            <p className="p-6 text-center text-sm text-muted-foreground">
              {t('chat.noResults')}
            </p>
          ) : (
            <ul className="divide-y divide-border">
              {shown.map((r) => (
                <li key={r.id}>
                  <RoomListItem
                    title={nameOf(r.petOwnerId, r.petOwnerName) || t('common.client')}
                    preview={r.lastMessage?.content || t('chat.noMessages')}
                    time={r.updatedAt}
                    unread={r.unreadCounts[uid] ?? 0}
                    selected={r.id === selectedId}
                    avatarLetter={(nameOf(r.petOwnerId, r.petOwnerName) || '?')
                      .charAt(0)
                      .toUpperCase()}
                    onClick={() => setSelectedId(r.id)}
                  />
                </li>
              ))}
            </ul>
          )}
        </aside>

        <section className={cn('min-w-0 flex-1 md:block', selectedId ? 'block' : 'hidden')}>
          {selectedId ? (
            <div className="flex h-full flex-col">
              <button
                type="button"
                onClick={() => setSelectedId(null)}
                className="flex items-center gap-1.5 border-b border-border px-4 py-2 text-sm text-muted-foreground md:hidden"
              >
                <ArrowLeft size={16} /> {t('chat.rooms')}
              </button>
              <div className="min-h-0 flex-1">
                <Conversation roomId={selectedId} />
              </div>
            </div>
          ) : (
            <div className="hidden h-full flex-col items-center justify-center gap-2 p-10 text-center text-sm text-muted-foreground md:flex">
              <Inbox size={32} className="text-muted-foreground/60" />
              {t('chat.pickRoom')}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
