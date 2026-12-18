import { ImagePlus, Trash2 } from 'lucide-react';
import { useRef, useState } from 'react';
import { AuthImage } from '@/components/common/AuthImage';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

/** Shrinks big phone photos in the browser so uploads stay small (the server accepts up to 2 MB). */
async function toDataUrl(file: File, max: number, mime: 'image/jpeg' | 'image/png') {
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bmp.width * scale);
  canvas.height = Math.round(bmp.height * scale);
  const ctx = canvas.getContext('2d')!;
  if (mime === 'image/jpeg') {
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }
  ctx.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL(mime, 0.85);
}

/**
 * Picture picker. value = the newly chosen image (data URL); existingPath = the picture already saved
 * (shown until a new one is chosen). photo -> JPEG, signature -> PNG (keeps transparent backgrounds).
 */
export function ImageUpload({ label, mode, value, onChange, existingPath, hint }: { label: string; mode: 'photo' | 'signature'; value?: string; onChange: (v?: string) => void; existingPath?: string | null; hint?: string }) {
  const input = useRef<HTMLInputElement>(null);
  const [err, setErr] = useState<string>();
  const box = mode === 'photo' ? 'h-28 w-28 rounded-full' : 'h-20 w-48 rounded-md';

  async function pick(file?: File) {
    if (!file) return;
    if (!file.type.startsWith('image/')) return setErr('Choose an image file (PNG, JPEG or WebP).');
    try {
      setErr(undefined);
      onChange(mode === 'photo' ? await toDataUrl(file, 1000, 'image/jpeg') : await toDataUrl(file, 800, 'image/png'));
    } catch {
      setErr('That image could not be read. Try another one.');
    }
  }

  return (
    <div className="space-y-2">
      <p className="text-sm font-medium">{label}</p>
      <div className="flex items-center gap-4">
        <div className={cn('flex items-center justify-center overflow-hidden border bg-muted', box)}>
          {value ? <img src={value} alt={label} className="h-full w-full object-cover" /> : existingPath ? <AuthImage path={existingPath} alt={label} className="h-full w-full object-cover" /> : <ImagePlus className="h-6 w-6 text-muted-foreground" />}
        </div>
        <div className="space-y-2">
          <input ref={input} type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" onChange={(e) => pick(e.target.files?.[0])} aria-label={label} />
          <div className="flex gap-2">
            <Button type="button" variant="outline" size="sm" onClick={() => input.current?.click()}>
              {value || existingPath ? 'Change' : 'Choose image'}
            </Button>
            {value && (
              <Button type="button" variant="ghost" size="sm" onClick={() => onChange(undefined)}>
                <Trash2 /> Remove
              </Button>
            )}
          </div>
          {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
          {err && <p className="text-xs text-destructive">{err}</p>}
        </div>
      </div>
    </div>
  );
}
