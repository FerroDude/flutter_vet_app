import { cn } from '@/lib/cn';
import { sameDay, shortDateFmt, timeFmt } from '@/lib/format';
import { t } from '@/i18n';

interface RoomListItemProps {
  title: string;
  preview: string;
  time?: Date;
  unread: number;
  selected: boolean;
  avatarLetter?: string;
  avatarTone?: 'primary' | 'muted';
  onClick: () => void;
}

/** A chat-room row (client + vet lists). Unread rooms get a 3px teal bar on
 *  the left edge, a semibold title, a stronger preview and a teal time —
 *  read rows stay quiet. */
export function RoomListItem({
  title,
  preview,
  time,
  unread,
  selected,
  avatarLetter,
  avatarTone = 'primary',
  onClick,
}: RoomListItemProps) {
  const hasUnread = unread > 0;
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'relative flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-secondary',
        'focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring',
        selected && 'bg-secondary',
      )}
    >
      {hasUnread && (
        <span
          aria-hidden="true"
          className="absolute inset-y-0 left-0 w-[3px] rounded-r-full bg-primary"
        />
      )}
      {avatarLetter !== undefined && (
        <span
          aria-hidden="true"
          className={cn(
            'grid h-10 w-10 shrink-0 place-items-center rounded-full font-semibold',
            avatarTone === 'primary'
              ? 'bg-primary-light text-primary'
              : 'bg-secondary text-muted-foreground',
          )}
        >
          {avatarLetter}
        </span>
      )}
      <span className="min-w-0 flex-1">
        <span className="flex items-center justify-between gap-2">
          <span
            className={cn(
              'truncate',
              hasUnread ? 'font-semibold text-foreground' : 'font-medium text-foreground',
            )}
          >
            {title}
          </span>
          {time && (
            <span
              className={cn(
                'shrink-0 text-[11px]',
                hasUnread ? 'font-semibold text-primary' : 'text-muted-foreground',
              )}
            >
              {(sameDay(time, new Date()) ? timeFmt : shortDateFmt).format(time)}
            </span>
          )}
        </span>
        {hasUnread && (
          <span className="sr-only">
            {t(unread === 1 ? 'chat.unreadA11y.one' : 'chat.unreadA11y.other', {
              count: unread,
            })}
          </span>
        )}
        <span className="flex items-center justify-between gap-2">
          <span
            className={cn(
              'truncate text-xs',
              hasUnread ? 'font-medium text-foreground' : 'text-muted-foreground',
            )}
          >
            {preview}
          </span>
          {hasUnread && (
            <span className="grid h-5 min-w-5 shrink-0 place-items-center rounded-full bg-primary px-1.5 text-[11px] font-semibold tabular-nums text-primary-foreground">
              {unread > 99 ? '99+' : unread}
            </span>
          )}
        </span>
      </span>
    </button>
  );
}
