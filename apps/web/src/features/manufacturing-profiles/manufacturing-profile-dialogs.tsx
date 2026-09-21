import type { ReactNode } from 'react';
import { useForm, useWatch, type UseFormReturn } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery } from '@tanstack/react-query';
import { z } from 'zod';
import { Loader2 } from 'lucide-react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { api } from '@/lib/api';
import { errorMessage } from '@/lib/errors';
import { optionalIntegerField, optionalTextField, toNullableText, toOptionalNumber, toOptionalText } from '@/lib/forms';
import { productOptionLabel } from '@/lib/format';
import type { CommissioningMode, FirmwareReference, ManufacturingProfileRecord, MatterConfiguration, ProductRecord } from '@/types/api';

/**
 * Manufacturing profile create/edit dialogs.
 *
 * A manufacturing profile is the configuration a future provisioning run will read: which provider runs
 * it, which firmware artifact it flashes, which Matter identifiers the device is assembled with, which
 * toolchain versions are expected, and how a future credential provider should *produce* a discriminator
 * and passcode.
 *
 * It deliberately stores no credential material — no discriminator, no setup passcode, no SPAKE2+
 * verifier, no DAC key. Only the modes are recorded, and the form says so, because a configuration record
 * an operator can edit must never become a secret store.
 *
 * Sections carry the API's replacement semantics: a saved section overwrites the stored one wholesale and
 * an all-blank section clears it. That is why the edit dialog submits whole sections rather than diffs.
 */

const FIRMWARE_PART_PATTERN = /^(?!\.)[A-Za-z0-9._-]{1,64}$/;
const PROVIDER_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/;
const COMMISSIONING_OPTIONS: Array<{ value: string; label: string }> = [
  { value: '', label: 'Not set' },
  { value: 'random', label: 'Random — generated per device' },
  { value: 'fixed', label: 'Fixed — same value for every device' },
  { value: 'derived', label: 'Derived — computed from the device identity' },
];

const firmwarePart = (label: string) =>
  z
    .string()
    .trim()
    .refine(value => value === '' || FIRMWARE_PART_PATTERN.test(value), `${label} must be a single path segment: letters, digits, dot, dash or underscore`);

const profileSchema = z
  .object({
    productId: z.string().min(1, 'Choose a product'),
    hardwareRevisionId: z.string().min(1, 'Choose a hardware revision'),
    name: z.string().trim().min(1, 'Profile name is required').max(120, 'Profile name must be at most 120 characters'),
    description: optionalTextField('Description', 2000),
    provisioningProvider: z.string().trim().regex(PROVIDER_PATTERN, 'Use letters, digits, dot, dash or underscore (for example esptool)'),
    firmwareDevice: firmwarePart('Firmware device'),
    firmwareHardwareRevision: firmwarePart('Firmware hardware revision'),
    firmwareFilename: firmwarePart('Firmware filename'),
    matterVendorId: optionalIntegerField('Matter vendor id', 1, 65535),
    matterProductId: optionalIntegerField('Matter product id', 1, 65535),
    matterDeviceType: optionalIntegerField('Matter device type', 0, 65535),
    toolingEspIdfVersion: optionalTextField('ESP-IDF version', 40),
    toolingEspMatterVersion: optionalTextField('ESP-Matter version', 40),
    discriminatorMode: z.enum(['', 'random', 'fixed', 'derived']),
    passcodeMode: z.enum(['', 'random', 'fixed', 'derived']),
  })
  .superRefine((values, ctx) => {
    // A firmware reference is a path; a half-filled one would address nothing.
    const parts: Array<[keyof typeof values, string]> = [
      ['firmwareDevice', values.firmwareDevice],
      ['firmwareHardwareRevision', values.firmwareHardwareRevision],
      ['firmwareFilename', values.firmwareFilename],
    ];
    const filled = parts.filter(([, value]) => value !== '').length;

    if (filled === 0 || filled === parts.length) return;
    parts
      .filter(([, value]) => value === '')
      .forEach(([field]) => ctx.addIssue({ code: z.ZodIssueCode.custom, path: [field], message: 'Fill in all three parts, or leave all three empty' }));
  });

type ProfileFormValues = z.infer<typeof profileSchema>;
type ProfileForm = UseFormReturn<ProfileFormValues>;

const emptyProfile: ProfileFormValues = {
  productId: '',
  hardwareRevisionId: '',
  name: '',
  description: '',
  provisioningProvider: '',
  firmwareDevice: '',
  firmwareHardwareRevision: '',
  firmwareFilename: '',
  matterVendorId: '',
  matterProductId: '',
  matterDeviceType: '',
  toolingEspIdfVersion: '',
  toolingEspMatterVersion: '',
  discriminatorMode: '',
  passcodeMode: '',
};

const toProfileValues = (profile: ManufacturingProfileRecord): ProfileFormValues => ({
  productId: profile.productId,
  hardwareRevisionId: profile.hardwareRevisionId,
  name: profile.name,
  description: profile.description ?? '',
  provisioningProvider: profile.provisioningProvider,
  firmwareDevice: profile.firmwareReference?.device ?? '',
  firmwareHardwareRevision: profile.firmwareReference?.hardwareRevision ?? '',
  firmwareFilename: profile.firmwareReference?.filename ?? '',
  matterVendorId: profile.matter.vendorId === null ? '' : String(profile.matter.vendorId),
  matterProductId: profile.matter.productId === null ? '' : String(profile.matter.productId),
  matterDeviceType: profile.matter.deviceType === null ? '' : String(profile.matter.deviceType),
  toolingEspIdfVersion: profile.tooling.espIdfVersion ?? '',
  toolingEspMatterVersion: profile.tooling.espMatterVersion ?? '',
  discriminatorMode: profile.commissioning.discriminatorMode ?? '',
  passcodeMode: profile.commissioning.passcodeMode ?? '',
});

const commissioningMode = (value: string): CommissioningMode | undefined => (value === '' ? undefined : (value as CommissioningMode));

/** `undefined` while the operator has left every field of the section blank — used by create. */
const firmwareReferenceOrUndefined = (values: ProfileFormValues): FirmwareReference | undefined =>
  values.firmwareDevice === ''
    ? undefined
    : { device: values.firmwareDevice, hardwareRevision: values.firmwareHardwareRevision, filename: values.firmwareFilename };

/** A whole section, or `null` for "clear it" — used by update, which replaces sections wholesale. */
const firmwareReferenceOrNull = (values: ProfileFormValues): FirmwareReference | null => firmwareReferenceOrUndefined(values) ?? null;

const matterOrUndefined = (values: ProfileFormValues): Partial<MatterConfiguration> | undefined => {
  const matter: Partial<MatterConfiguration> = {
    vendorId: toOptionalNumber(values.matterVendorId),
    productId: toOptionalNumber(values.matterProductId),
    deviceType: toOptionalNumber(values.matterDeviceType),
  };

  return Object.values(matter).some(value => value !== undefined) ? matter : undefined;
};

const matterOrNull = (values: ProfileFormValues): MatterConfiguration | null => {
  const matter = matterOrUndefined(values);
  if (!matter) return null;

  return { vendorId: matter.vendorId ?? null, productId: matter.productId ?? null, deviceType: matter.deviceType ?? null };
};

const toolingOrUndefined = (values: ProfileFormValues) => {
  const tooling = {
    espIdfVersion: toOptionalText(values.toolingEspIdfVersion),
    espMatterVersion: toOptionalText(values.toolingEspMatterVersion),
  };

  return tooling.espIdfVersion === undefined && tooling.espMatterVersion === undefined ? undefined : tooling;
};

const commissioningOrUndefined = (values: ProfileFormValues) => {
  const commissioning = { discriminatorMode: commissioningMode(values.discriminatorMode), passcodeMode: commissioningMode(values.passcodeMode) };

  return commissioning.discriminatorMode === undefined && commissioning.passcodeMode === undefined ? undefined : commissioning;
};

function Section({ title, description, children }: { title: string; description: string; children: ReactNode }) {
  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-sm">{title}</CardTitle>
        <CardDescription className="text-xs">{description}</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4 sm:grid-cols-3">{children}</CardContent>
    </Card>
  );
}

function Field({ id, label, hint, error, children }: { id: string; label: string; hint?: string; error?: string; children: ReactNode }) {
  return (
    <div className="space-y-2">
      <Label htmlFor={id}>{label}</Label>
      {children}
      {hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
    </div>
  );
}

function FirmwareReferenceFields({ form }: { form: ProfileForm }) {
  return (
    <Section title="Firmware reference" description="Which artifact in the OTA firmware tree this profile flashes. Fill in all three parts, or none.">
      <Field
        id="profile-firmware-device"
        label="Device"
        hint="First path segment"
        error={form.formState.errors.firmwareDevice?.message}
      >
        <Input id="profile-firmware-device" className="font-mono" autoComplete="off" placeholder="aura-sensor" {...form.register('firmwareDevice')} />
      </Field>
      <Field id="profile-firmware-revision" label="Hardware revision" hint="Second path segment" error={form.formState.errors.firmwareHardwareRevision?.message}>
        <Input id="profile-firmware-revision" className="font-mono" autoComplete="off" placeholder="rev-a" {...form.register('firmwareHardwareRevision')} />
      </Field>
      <Field id="profile-firmware-filename" label="Filename" hint="Third path segment" error={form.formState.errors.firmwareFilename?.message}>
        <Input id="profile-firmware-filename" className="font-mono" autoComplete="off" placeholder="aura-sensor.bin" {...form.register('firmwareFilename')} />
      </Field>
    </Section>
  );
}

function MatterFields({ form }: { form: ProfileForm }) {
  return (
    <Section title="Matter identifiers" description="Used when the device is assembled. These are public identifiers, not credentials.">
      <Field id="profile-matter-vendor-id" label="Vendor id" hint="1–65535" error={form.formState.errors.matterVendorId?.message}>
        <Input id="profile-matter-vendor-id" inputMode="numeric" autoComplete="off" placeholder="Not set" {...form.register('matterVendorId')} />
      </Field>
      <Field id="profile-matter-product-id" label="Product id" hint="1–65535" error={form.formState.errors.matterProductId?.message}>
        <Input id="profile-matter-product-id" inputMode="numeric" autoComplete="off" placeholder="Not set" {...form.register('matterProductId')} />
      </Field>
      <Field id="profile-matter-device-type" label="Device type" hint="0–65535; 0 means unspecified" error={form.formState.errors.matterDeviceType?.message}>
        <Input id="profile-matter-device-type" inputMode="numeric" autoComplete="off" placeholder="Not set" {...form.register('matterDeviceType')} />
      </Field>
    </Section>
  );
}

function ToolingFields({ form }: { form: ProfileForm }) {
  return (
    <Section title="Toolchain" description="Versions this profile was validated against. Recorded for traceability; nothing is downloaded from here.">
      <Field id="profile-tooling-idf" label="ESP-IDF version" error={form.formState.errors.toolingEspIdfVersion?.message}>
        <Input id="profile-tooling-idf" className="font-mono" autoComplete="off" placeholder="Not set" {...form.register('toolingEspIdfVersion')} />
      </Field>
      <Field id="profile-tooling-matter" label="ESP-Matter version" error={form.formState.errors.toolingEspMatterVersion?.message}>
        <Input id="profile-tooling-matter" className="font-mono" autoComplete="off" placeholder="Not set" {...form.register('toolingEspMatterVersion')} />
      </Field>
    </Section>
  );
}

function CommissioningFields({ form }: { form: ProfileForm }) {
  return (
    <Section
      title="Commissioning policy"
      description="How a future provisioning run produces the discriminator and passcode. Only the mode is stored — never the credential itself."
    >
      <Field id="profile-discriminator-mode" label="Discriminator mode">
        <select
          id="profile-discriminator-mode"
          className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
          {...form.register('discriminatorMode')}
        >
          {COMMISSIONING_OPTIONS.map(option => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </Field>
      <Field id="profile-passcode-mode" label="Passcode mode">
        <select id="profile-passcode-mode" className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm" {...form.register('passcodeMode')}>
          {COMMISSIONING_OPTIONS.map(option => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </Field>
    </Section>
  );
}

export function CreateManufacturingProfileDialog({
  open,
  onOpenChange,
  onCreated,
  products,
  defaultProductId,
  defaultHardwareRevisionId,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated: () => void;
  products: ProductRecord[];
  defaultProductId: string;
  defaultHardwareRevisionId: string;
}) {
  const form = useForm<ProfileFormValues>({
    resolver: zodResolver(profileSchema),
    defaultValues: { ...emptyProfile, productId: defaultProductId, hardwareRevisionId: defaultHardwareRevisionId },
  });

  const productId = useWatch({ control: form.control, name: 'productId' });
  const revisionId = useWatch({ control: form.control, name: 'hardwareRevisionId' });

  const revisionsQuery = useQuery({
    queryKey: ['hardware-revisions', 'options', productId],
    queryFn: ({ signal }) => api.hardwareRevisions.list({ productId, pageSize: 100 }, signal),
    enabled: productId !== '',
    retry: false,
  });

  const createMutation = useMutation({
    mutationFn: (values: ProfileFormValues) =>
      api.manufacturingProfiles.create({
        productId: values.productId,
        hardwareRevisionId: values.hardwareRevisionId,
        name: values.name,
        description: toOptionalText(values.description),
        provisioningProvider: values.provisioningProvider,
        firmwareReference: firmwareReferenceOrUndefined(values),
        matter: matterOrUndefined(values),
        tooling: toolingOrUndefined(values),
        commissioning: commissioningOrUndefined(values),
      }),
    onSuccess: () => {
      form.reset();
      onCreated();
    },
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl">
        <DialogHeader>
          <DialogTitle>New manufacturing profile</DialogTitle>
          <DialogDescription>
            How one product and hardware revision pair is manufactured. This is configuration — it describes no individual device, and it stores no credentials.
          </DialogDescription>
        </DialogHeader>

        <form id="create-profile-form" className="space-y-4" onSubmit={form.handleSubmit(values => createMutation.mutate(values))} noValidate>
          {createMutation.isError ? (
            <Alert variant="destructive">
              <AlertTitle>Could not create the profile</AlertTitle>
              <AlertDescription>{errorMessage(createMutation.error)}</AlertDescription>
            </Alert>
          ) : null}

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm">Identity</CardTitle>
              <CardDescription className="text-xs">The profile belongs to this product and revision pair for good.</CardDescription>
            </CardHeader>
            <CardContent className="grid gap-4 sm:grid-cols-2">
              <Field id="profile-product" label="Product" error={form.formState.errors.productId?.message}>
                <select
                  id="profile-product"
                  className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
                  value={productId}
                  onChange={event => {
                    form.setValue('productId', event.target.value, { shouldValidate: true });
                    // The revision belongs to a product, so the previous choice cannot survive a change here.
                    form.setValue('hardwareRevisionId', '');
                  }}
                >
                  <option value="">Choose a product</option>
                  {products.map(product => (
                    <option key={product.id} value={product.id}>
                      {productOptionLabel(product)}
                    </option>
                  ))}
                </select>
              </Field>
              <Field
                id="profile-revision"
                label="Hardware revision"
                hint={productId === '' ? 'Choose a product first' : undefined}
                error={form.formState.errors.hardwareRevisionId?.message}
              >
                <select
                  id="profile-revision"
                  className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
                  value={revisionId}
                  disabled={productId === '' || revisionsQuery.isPending}
                  onChange={event => form.setValue('hardwareRevisionId', event.target.value, { shouldValidate: true })}
                >
                  <option value="">Choose a revision</option>
                  {(revisionsQuery.data?.items ?? []).map(revision => (
                    <option key={revision.id} value={revision.id}>
                      {revision.code}
                      {revision.name ? ` — ${revision.name}` : ''}
                    </option>
                  ))}
                </select>
              </Field>
              <Field id="profile-name" label="Profile name" error={form.formState.errors.name?.message}>
                <Input id="profile-name" placeholder="Pilot build" {...form.register('name')} />
              </Field>
              <Field id="profile-description" label="Description" error={form.formState.errors.description?.message}>
                <Textarea id="profile-description" rows={2} {...form.register('description')} />
              </Field>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm">Provisioning</CardTitle>
              <CardDescription className="text-xs">
                The provider is an identifier that a future provisioning run resolves against its own registry — never a command or a path.
              </CardDescription>
            </CardHeader>
            <CardContent className="grid gap-4 sm:grid-cols-3">
              <Field
                id="profile-provider"
                label="Provisioning provider"
                hint="For example esptool or esp-matter. Stored lowercase."
                error={form.formState.errors.provisioningProvider?.message}
              >
                <Input id="profile-provider" className="font-mono" autoComplete="off" placeholder="esptool" {...form.register('provisioningProvider')} />
              </Field>
            </CardContent>
          </Card>

          <FirmwareReferenceFields form={form} />
          <MatterFields form={form} />
          <ToolingFields form={form} />
          <CommissioningFields form={form} />
        </form>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={createMutation.isPending}>
            Cancel
          </Button>
          <Button type="submit" form="create-profile-form" disabled={createMutation.isPending}>
            {createMutation.isPending ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : null}
            Create profile
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function EditManufacturingProfileDialog({
  profile,
  onOpenChange,
  onUpdated,
}: {
  profile: ManufacturingProfileRecord | null;
  onOpenChange: (open: boolean) => void;
  onUpdated: () => void;
}) {
  const form = useForm<ProfileFormValues>({
    resolver: zodResolver(profileSchema),
    defaultValues: emptyProfile,
    values: profile ? toProfileValues(profile) : undefined,
  });

  const updateMutation = useMutation({
    mutationFn: (values: ProfileFormValues) =>
      api.manufacturingProfiles.update(profile!.id, {
        name: values.name,
        description: toNullableText(values.description),
        provisioningProvider: values.provisioningProvider,
        firmwareReference: firmwareReferenceOrNull(values),
        matter: matterOrNull(values),
        tooling: toolingOrUndefined(values) ?? null,
        commissioning: commissioningOrUndefined(values) ?? null,
      }),
    onSuccess: onUpdated,
  });

  if (!profile) return null;

  return (
    <Dialog open={profile !== null} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl">
        <DialogHeader>
          <DialogTitle>Edit {profile.name}</DialogTitle>
          <DialogDescription>
            {profile.productCode} · {profile.hardwareRevisionCode}. The product and revision are fixed; activate or deactivate the profile from the list.
          </DialogDescription>
        </DialogHeader>

        <form id="edit-profile-form" className="space-y-4" onSubmit={form.handleSubmit(values => updateMutation.mutate(values))} noValidate>
          {updateMutation.isError ? (
            <Alert variant="destructive">
              <AlertTitle>Could not save</AlertTitle>
              <AlertDescription>{errorMessage(updateMutation.error)}</AlertDescription>
            </Alert>
          ) : null}

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm">Identity</CardTitle>
              <CardDescription className="text-xs">Clearing a text field removes the value; saving a section replaces it whole.</CardDescription>
            </CardHeader>
            <CardContent className="grid gap-4 sm:grid-cols-2">
              <Field id="edit-profile-name" label="Profile name" error={form.formState.errors.name?.message}>
                <Input id="edit-profile-name" {...form.register('name')} />
              </Field>
              <Field id="edit-profile-provider" label="Provisioning provider" hint="An identifier, never a command" error={form.formState.errors.provisioningProvider?.message}>
                <Input id="edit-profile-provider" className="font-mono" autoComplete="off" {...form.register('provisioningProvider')} />
              </Field>
              <Field id="edit-profile-description" label="Description" error={form.formState.errors.description?.message}>
                <Textarea id="edit-profile-description" rows={2} {...form.register('description')} />
              </Field>
            </CardContent>
          </Card>

          <FirmwareReferenceFields form={form} />
          <MatterFields form={form} />
          <ToolingFields form={form} />
          <CommissioningFields form={form} />

          <p className="text-xs text-muted-foreground">
            Configuration only. A discriminator, setup passcode, verifier or DAC key is produced during provisioning and is never stored on this record.
          </p>
        </form>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={updateMutation.isPending}>
            Cancel
          </Button>
          <Button type="submit" form="edit-profile-form" disabled={updateMutation.isPending}>
            {updateMutation.isPending ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : null}
            Save changes
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
