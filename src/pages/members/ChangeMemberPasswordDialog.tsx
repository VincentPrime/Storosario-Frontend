import { useEffect, useState } from 'react';
import { Field, FormDialog } from '@/components/common/forms';
import { Input } from '@/components/ui/input';
import { useAction } from '@/hooks/use-action';
import { api } from '@/lib/api';
import { fullName } from '@/lib/format';
import type { Member } from '@/lib/types';
import { Eye,EyeOff } from 'lucide-react';

/** Superadmin: set a new password for a member. */
export function ChangeMemberPasswordDialog({ member, onClose }: { member?: Member; onClose: () => void }) {
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showPassword1, setShowPassword1] = useState(false);

  const [confirm, setConfirm] = useState('');
  const [err, setErr] = useState<string>();
  useEffect(() => {
    setPassword('');
    setConfirm('');
    setErr(undefined);
  }, [member]);
  const save = useAction(() => api.patch(`/members/${member!.id}/password`, { password }), {
    success: 'Password changed',
    invalidate: [['members']],
    onSuccess: onClose,
  });
  return (
    <FormDialog
      open={!!member}
      onOpenChange={(o) => !o && onClose()}
      title="Change member password"
      description={member ? `Set a new password for ${fullName(member)}${member.username ? ` (@${member.username})` : ''}. They can sign in with it right away.` : undefined}
      submitLabel="Change password"
      pending={save.isPending}
      onSubmit={(e) => {
        e.preventDefault();
        if (password.length < 8) return setErr('Password must be at least 8 characters.');
        if (password !== confirm) return setErr('The two passwords do not match.');
        setErr(undefined);
        save.mutate(undefined);
      }}
    >
      <Field label="New password">
      <div className="relative">
        <Input
          type={showPassword ? "text" : "password"}
          autoComplete="new-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className="pr-10"
        />

        <button
          type="button"
          onClick={() => setShowPassword(!showPassword)}
          className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground"
        >
          {showPassword ? (
            <EyeOff size={18} />
          ) : (
            <Eye size={18} />
          )}
        </button>
      </div>
      </Field>
      <Field label="Confirm new password" error={err}>
        <div className="relative">
        <Input
          type={showPassword1 ? "text" : "password"}
          autoComplete="new-password"
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
          className="pr-10"
        />

        <button
          type="button"
          onClick={() => setShowPassword1(!showPassword1)}
          className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground"
        >
          {showPassword ? (
            <EyeOff size={18} />
          ) : (
            <Eye size={18} />
          )}
        </button>
      </div>
      </Field>
    </FormDialog>
  );
}
