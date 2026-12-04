import { useEffect, useRef, useState } from 'react';
import { PawPrint } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Spinner } from '@/components/Spinner';
import { PhotoCropDialog } from './PhotoCropDialog';
import { t } from '@/i18n';

interface PetPhotoPickerProps {
  photoUrl: string | null;
  photo: Blob | null;
  name: string;
  onPick: (b: Blob) => void;
  onRemove: () => void;
  /** A save is in flight: spinner over the preview, controls disabled. */
  busy?: boolean;
  disabled?: boolean;
}

/** Round photo preview + pick/remove controls for the pet form. Picking a file
 *  opens the crop dialog so the owner chooses the visible square. */
export function PetPhotoPicker({ photoUrl, photo, name, onPick, onRemove, busy, disabled }: PetPhotoPickerProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState<File | null>(null);
  const [objectUrl, setObjectUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!photo) {
      setObjectUrl(null);
      return;
    }
    const url = URL.createObjectURL(photo);
    setObjectUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [photo]);

  const src = objectUrl ?? photoUrl;

  return (
    <div className="flex items-center gap-4">
      <div className="relative flex h-24 w-24 shrink-0 items-center justify-center overflow-hidden rounded-full bg-primary-light">
        {src ? (
          <img src={src} alt={name} className="h-full w-full object-cover" />
        ) : name.trim() ? (
          <span className="font-display text-4xl font-semibold leading-none text-primary/70">
            {name.trim().charAt(0).toUpperCase()}
          </span>
        ) : (
          <PawPrint size={32} className="text-primary/70" />
        )}
        {busy && (
          <div className="absolute inset-0 grid place-items-center bg-foreground/40">
            <Spinner size={22} />
          </div>
        )}
      </div>
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" disabled={disabled || busy} onClick={() => inputRef.current?.click()}>
          {src ? t('pets.changePhoto') : t('pets.pickPhoto')}
        </Button>
        {src && (
          <Button type="button" variant="ghost" disabled={disabled || busy} onClick={onRemove}>
            {t('common.remove')}
          </Button>
        )}
      </div>
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (f) setPending(f);
        }}
      />
      <PhotoCropDialog
        file={pending}
        onCancel={() => setPending(null)}
        onConfirm={(blob) => {
          setPending(null);
          onPick(blob);
        }}
      />
    </div>
  );
}
