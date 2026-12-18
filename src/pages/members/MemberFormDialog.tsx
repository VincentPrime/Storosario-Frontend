import { zodResolver } from '@hookform/resolvers/zod';
import { useEffect, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { z } from 'zod';
import { Field, FormDialog } from '@/components/common/forms';
import { ImageUpload } from '@/components/common/ImageUpload';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { useAction } from '@/hooks/use-action';
import { api } from '@/lib/api';
import { fullName } from '@/lib/format';
import type { Member } from '@/lib/types';

const SEX = ['Male', 'Female'];
const CIVIL = ['Single', 'Married', 'Widowed', 'Separated', 'Divorced'];

const text = (max: number) => z.string().trim().max(max, `Max ${max} characters`).optional();
const profileShape = {
  firstname: z.string().trim().min(1, 'Required').max(30, 'Max 30 characters'),
  lastname: z.string().trim().min(1, 'Required').max(30, 'Max 30 characters'),
  middlename: text(30),
  birthday: z.string().optional(),
  phone_number: text(20),
  address: z.string().optional(),
  sex: z.string().optional(),
  civil_status: z.string().optional(),
  religion: text(100),
  birth_place: text(200),
};
const additionalShape = {
  occupation: text(200),
  occu_position: text(200),
  serv_years: text(50),
  income: text(100),
  comp_name: text(100),
  emergency_contact: text(100),
  valid_id_1: text(100),
  id_no_1: text(50),
  valid_id_2: text(100),
  id_no_2: text(50),
};
const createSchema = z.object({
  ...profileShape,
  ...additionalShape,
  username: z.string().trim().min(3, 'At least 3 characters').max(20, 'Max 20 characters'),
  email: z.string().trim().email('Enter a valid email'),
  password: z.string().min(8, 'At least 8 characters'),
});
const editSchema = z.object({ ...profileShape, ...additionalShape });
type Values = z.infer<typeof createSchema>;

const PROFILE_KEYS = Object.keys(profileShape) as (keyof typeof profileShape)[];
const ADDITIONAL_KEYS = Object.keys(additionalShape) as (keyof typeof additionalShape)[];

const blank: Values = Object.fromEntries([...PROFILE_KEYS, ...ADDITIONAL_KEYS, 'username', 'email', 'password'].map((k) => [k, ''])) as Values;

/** Empty strings are dropped so the backend's optional() validators pass. */
const compact = <T extends Record<string, unknown>>(o: T) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== '' && v !== undefined)) as Partial<T>;
const pick = <T extends Record<string, any>, K extends string>(o: T, keys: readonly K[]) => Object.fromEntries(keys.map((k) => [k, o[k]])) as Record<K, any>;

export function MemberFormDialog({ open, onOpenChange, member, onCreated }: { open: boolean; onOpenChange: (o: boolean) => void; member?: Member; onCreated?: (m: Member) => void }) {
  const editing = !!member;
  const form = useForm<Values>({ resolver: zodResolver(editing ? (editSchema as unknown as typeof createSchema) : createSchema), defaultValues: blank });
  const errs = form.formState.errors;
  const [photo, setPhoto] = useState<string>();
  const [signature, setSignature] = useState<string>();

  useEffect(() => {
    if (!open) return;
    setPhoto(undefined);
    setSignature(undefined);
    if (!member) return form.reset(blank);
    const a = member.additional ?? {};
    form.reset({
      ...blank,
      firstname: member.firstname,
      lastname: member.lastname,
      middlename: member.middlename ?? '',
      birthday: member.birthday?.slice(0, 10) ?? '',
      phone_number: member.phone_number ?? '',
      address: member.address ?? '',
      sex: member.sex ?? '',
      civil_status: member.civil_status ?? '',
      religion: member.religion ?? '',
      birth_place: member.birth_place ?? '',
      ...Object.fromEntries(ADDITIONAL_KEYS.map((k) => [k, a[k] ?? ''])),
    });
  }, [open, member, form]);

  const save = useAction(
    (v: Values) => {
      const images = { ...(photo ? { profile_pict: photo } : {}), ...(signature ? { signature_pict: signature } : {}) };
      const additional = Object.fromEntries(ADDITIONAL_KEYS.map((k) => [k, (v[k] ?? '').trim()]));
      if (editing) return api.put<Member>(`/members/${member!.id}`, { ...compact(pick(v, PROFILE_KEYS)), additional, ...images }); // '' clears a value
      const filled = compact(additional);
      return api.post<Member>('/members', { ...compact({ ...pick(v, PROFILE_KEYS), username: v.username, email: v.email, password: v.password }), ...(Object.keys(filled).length ? { additional: filled } : {}), ...images });
    },
    {
      success: (m) => (editing ? 'Member details saved' : `${fullName(m)} registered`),
      invalidate: [['members'], ['member'], ['file']],
      onSuccess: (m) => {
        onOpenChange(false);
        if (!editing) onCreated?.(m);
      },
    },
  );

  const f = form.register;
  const choice = (name: 'sex' | 'civil_status', label: string, options: string[]) => (
    <Field label={label}>
      <Controller
        control={form.control}
        name={name}
        render={({ field }) => (
          <Select value={field.value || undefined} onValueChange={field.onChange}>
            <SelectTrigger>
              <SelectValue placeholder="Select" />
            </SelectTrigger>
            <SelectContent>
              {options.map((o) => (
                <SelectItem key={o} value={o}>
                  {o}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
      />
    </Field>
  );

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      wide
      title={editing ? 'Edit member' : 'Register a member'}
      description={editing ? 'Update personal details and pictures. Login credentials are managed separately.' : 'Creates the member profile, a login, and a financial record in one step.'}
      submitLabel={editing ? 'Save changes' : 'Register member'}
      pending={save.isPending}
      onSubmit={form.handleSubmit((v) => save.mutate(v))}
    >
      <div className="grid gap-6 sm:grid-cols-2">
        <ImageUpload label="Profile picture" mode="photo" value={photo} onChange={setPhoto} existingPath={member?.profile_pict} hint="PNG, JPEG or WebP" />
        <ImageUpload label="Signature" mode="signature" value={signature} onChange={setSignature} existingPath={member?.signature_pict} hint="Photo or scan of the signature" />
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="First name" error={errs.firstname?.message}>
          <Input {...f('firstname')} aria-invalid={!!errs.firstname} />
        </Field>
        <Field label="Middle name" error={errs.middlename?.message}>
          <Input {...f('middlename')} />
        </Field>
        <Field label="Last name" error={errs.lastname?.message}>
          <Input {...f('lastname')} aria-invalid={!!errs.lastname} />
        </Field>
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Birthday">
          <Input type="date" {...f('birthday')} />
        </Field>
        {choice('sex', 'Sex', SEX)}
        {choice('civil_status', 'Civil status', CIVIL)}
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Birth place" error={errs.birth_place?.message}>
          <Input {...f('birth_place')} />
        </Field>
        <Field label="Religion" error={errs.religion?.message}>
          <Input {...f('religion')} />
        </Field>
        <Field label="Phone number" error={errs.phone_number?.message}>
          <Input type="tel" {...f('phone_number')} />
        </Field>
      </div>
      <Field label="Address">
        <Textarea rows={2} {...f('address')} />
      </Field>

      <div className="space-y-4 rounded-md border bg-muted/40 p-4">
        <p className="text-sm font-medium">Additional information</p>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Occupation" error={errs.occupation?.message}>
            <Input {...f('occupation')} />
          </Field>
          <Field label="Position" error={errs.occu_position?.message}>
            <Input {...f('occu_position')} />
          </Field>
          <Field label="Years of service" error={errs.serv_years?.message}>
            <Input {...f('serv_years')} />
          </Field>
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Income" error={errs.income?.message}>
            <Input {...f('income')} />
          </Field>
          <Field label="Company name" error={errs.comp_name?.message}>
            <Input {...f('comp_name')} />
          </Field>
          <Field label="Emergency contact" error={errs.emergency_contact?.message}>
            <Input {...f('emergency_contact')} />
          </Field>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Valid ID 1" error={errs.valid_id_1?.message}>
            <Input placeholder="e.g. Driver's license" {...f('valid_id_1')} />
          </Field>
          <Field label="ID no. 1" error={errs.id_no_1?.message}>
            <Input {...f('id_no_1')} />
          </Field>
          <Field label="Valid ID 2" error={errs.valid_id_2?.message}>
            <Input placeholder="e.g. Passport" {...f('valid_id_2')} />
          </Field>
          <Field label="ID no. 2" error={errs.id_no_2?.message}>
            <Input {...f('id_no_2')} />
          </Field>
        </div>
      </div>

      {!editing && (
        <div className="space-y-4 rounded-md border bg-muted/40 p-4">
          <p className="text-sm font-medium">Member login</p>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Username" error={errs.username?.message}>
              <Input autoComplete="off" {...f('username')} aria-invalid={!!errs.username} />
            </Field>
            <Field label="Email" error={errs.email?.message}>
              <Input type="email" autoComplete="off" {...f('email')} aria-invalid={!!errs.email} />
            </Field>
          </div>
          <Field label="Temporary password" error={errs.password?.message} hint="At least 8 characters. The member can sign in with it right away.">
            <Input type="password" autoComplete="new-password" {...f('password')} aria-invalid={!!errs.password} />
          </Field>
        </div>
      )}
    </FormDialog>
  );
}
