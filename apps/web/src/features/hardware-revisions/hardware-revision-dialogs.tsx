import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import { z } from 'zod';
import { Loader2 } from 'lucide-react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { api } from '@/lib/api';
import { errorMessage } from '@/lib/errors';
import { formatBytes, productOptionLabel } from '@/lib/format';
import { optionalIntegerField, optionalTextField, toNullableNumber, toNullableText, toOptionalNumber, toOptionalText } from '@/lib/forms';
import type { HardwareRevisionRecord, ProductRecord } from '@/types/api';

/**
 * Hardware revision create/edit dialogs.
 *
 * A revision is one physical design of a product — the pairing a manufacturing profile is built on and
 * the folder the OTA tree serves firmware from. Both `productId` and `code` therefore settle at creation
 * and are read-only afterwards: re-parenting or renaming would re-point firmware and profile records
 * that nobody edited. A design change is a new revision instead.
 *
 * `flashSize` is entered in bytes because that is what the API stores and what a partition table is
 * expressed in, with the binary equivalent shown alongside so 4194304 is recognisably 4 MiB.
 */

const CODE_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]{0,31}$/;

const createRevisionSchema = z.object({
  productId: z.string().min(1, 'Choose a product'),
  code: z.string().trim().regex(CODE_PATTERN, 'Use 1–32 characters: letters, digits, dot, dash or underscore (for example REV-A)'),
  name: optionalTextField('Name', 120),
  chip: z.string().trim().regex(CODE_PATTERN, 'Use 1–32 characters, for example ESP32-C6'),
  flashSize: optionalIntegerField('Flash size', 1, 1024 * 1024 * 1024),
  partitionScheme: optionalTextField('Partition scheme', 64),
  espIdfVersion: optionalTextField('ESP-IDF version', 40),
  espMatterVersion: optionalTextField('ESP-Matter version', 40),
});

const editRevisionSchema = z.object({
  name: optionalTextField('Name', 120),
  chip: z.string().trim().regex(CODE_PATTERN, 'Use 1–32 characters, for example ESP32-C6'),
  flashSize: optionalIntegerField('Flash size', 1, 1024 * 1024 * 1024),
  partitionScheme: optionalTextField('Partition scheme', 64),
  espIdfVersion: optionalTextField('ESP-IDF version', 40),
  espMatterVersion: optionalTextField('ESP-Matter version', 40),
});

type CreateRevisionValues = z.infer<typeof createRevisionSchema>;
type EditRevisionValues = z.infer<typeof editRevisionSchema>;

export function CreateHardwareRevisionDialog({
  open,
  onOpenChange,
  onCreated,
  products,
  defaultProductId,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated: () => void;
  products: ProductRecord[];
  defaultProductId: string;
}) {
  const form = useForm<CreateRevisionValues>({
    resolver: zodResolver(createRevisionSchema),
    defaultValues: {
      productId: defaultProductId,
      code: '',
      name: '',
      chip: '',
      flashSize: '',
      partitionScheme: '',
      espIdfVersion: '',
      espMatterVersion: '',
    },
  });

  const createMutation = useMutation({
    mutationFn: (values: CreateRevisionValues) =>
      api.hardwareRevisions.create({
        productId: values.productId,
        code: values.code,
        name: toOptionalText(values.name),
        chip: values.chip,
        flashSize: toOptionalNumber(values.flashSize),
        partitionScheme: toOptionalText(values.partitionScheme),
        espIdfVersion: toOptionalText(values.espIdfVersion),
        espMatterVersion: toOptionalText(values.espMatterVersion),
      }),
    onSuccess: () => {
      form.reset();
      onCreated();
    },
  });

  const flashSize = useWatch({ control: form.control, name: 'flashSize' });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>New hardware revision</DialogTitle>
          <DialogDescription>A revision describes one physical design. Manufacturing profiles are built on a product and revision pair.</DialogDescription>
        </DialogHeader>

        <form id="create-revision-form" className="space-y-4" onSubmit={form.handleSubmit(values => createMutation.mutate(values))} noValidate>
          {createMutation.isError ? (
            <Alert variant="destructive">
              <AlertTitle>Could not create the revision</AlertTitle>
              <AlertDescription>{errorMessage(createMutation.error)}</AlertDescription>
            </Alert>
          ) : null}

          <div className="space-y-2">
            <Label htmlFor="new-revision-product">Product</Label>
            <select
              id="new-revision-product"
              className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
              {...form.register('productId')}
            >
              <option value="">Choose a product</option>
              {products.map(product => (
                <option key={product.id} value={product.id}>
                  {productOptionLabel(product)}
                </option>
              ))}
            </select>
            <p className="text-xs text-muted-foreground">The revision belongs to this product for good. A design change is a new revision.</p>
            {form.formState.errors.productId ? <p className="text-sm text-destructive">{form.formState.errors.productId.message}</p> : null}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="new-revision-code">Revision code</Label>
              <Input id="new-revision-code" className="font-mono uppercase" autoComplete="off" placeholder="REV-A" {...form.register('code')} />
              <p className="text-xs text-muted-foreground">Unique within the product. Stored uppercase.</p>
              {form.formState.errors.code ? <p className="text-sm text-destructive">{form.formState.errors.code.message}</p> : null}
            </div>

            <div className="space-y-2">
              <Label htmlFor="new-revision-name">Name</Label>
              <Input id="new-revision-name" placeholder="Optional" {...form.register('name')} />
              {form.formState.errors.name ? <p className="text-sm text-destructive">{form.formState.errors.name.message}</p> : null}
            </div>

            <div className="space-y-2">
              <Label htmlFor="new-revision-chip">Chip</Label>
              <Input id="new-revision-chip" className="font-mono" autoComplete="off" placeholder="ESP32-C6" {...form.register('chip')} />
              {form.formState.errors.chip ? <p className="text-sm text-destructive">{form.formState.errors.chip.message}</p> : null}
            </div>

            <div className="space-y-2">
              <Label htmlFor="new-revision-flash">Flash size (bytes)</Label>
              <Input id="new-revision-flash" inputMode="numeric" autoComplete="off" placeholder="4194304" {...form.register('flashSize')} />
              <p className="text-xs text-muted-foreground">{flashSize === '' ? 'Optional. 4194304 bytes is 4 MiB.' : `${flashSize} bytes is ${formatBytes(Number(flashSize))}.`}</p>
              {form.formState.errors.flashSize ? <p className="text-sm text-destructive">{form.formState.errors.flashSize.message}</p> : null}
            </div>

            <div className="space-y-2">
              <Label htmlFor="new-revision-partition">Partition scheme</Label>
              <Input id="new-revision-partition" className="font-mono" autoComplete="off" placeholder="Optional" {...form.register('partitionScheme')} />
              {form.formState.errors.partitionScheme ? <p className="text-sm text-destructive">{form.formState.errors.partitionScheme.message}</p> : null}
            </div>

            <div className="space-y-2">
              <Label htmlFor="new-revision-idf">ESP-IDF version</Label>
              <Input id="new-revision-idf" className="font-mono" autoComplete="off" placeholder="Optional" {...form.register('espIdfVersion')} />
              {form.formState.errors.espIdfVersion ? <p className="text-sm text-destructive">{form.formState.errors.espIdfVersion.message}</p> : null}
            </div>

            <div className="space-y-2">
              <Label htmlFor="new-revision-matter">ESP-Matter version</Label>
              <Input id="new-revision-matter" className="font-mono" autoComplete="off" placeholder="Optional" {...form.register('espMatterVersion')} />
              {form.formState.errors.espMatterVersion ? <p className="text-sm text-destructive">{form.formState.errors.espMatterVersion.message}</p> : null}
            </div>
          </div>
        </form>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={createMutation.isPending}>
            Cancel
          </Button>
          <Button type="submit" form="create-revision-form" disabled={createMutation.isPending}>
            {createMutation.isPending ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : null}
            Create revision
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function EditHardwareRevisionDialog({
  revision,
  onOpenChange,
  onUpdated,
}: {
  revision: HardwareRevisionRecord | null;
  onOpenChange: (open: boolean) => void;
  onUpdated: () => void;
}) {
  const form = useForm<EditRevisionValues>({
    resolver: zodResolver(editRevisionSchema),
    defaultValues: { name: '', chip: '', flashSize: '', partitionScheme: '', espIdfVersion: '', espMatterVersion: '' },
    values: revision
      ? {
          name: revision.name ?? '',
          chip: revision.chip,
          flashSize: revision.flashSize === null ? '' : String(revision.flashSize),
          partitionScheme: revision.partitionScheme ?? '',
          espIdfVersion: revision.espIdfVersion ?? '',
          espMatterVersion: revision.espMatterVersion ?? '',
        }
      : undefined,
  });

  const updateMutation = useMutation({
    mutationFn: (values: EditRevisionValues) =>
      api.hardwareRevisions.update(revision!.id, {
        name: toNullableText(values.name),
        chip: values.chip,
        // `null` clears the value; an empty string would fail integer validation on the server.
        flashSize: toNullableNumber(values.flashSize),
        partitionScheme: toNullableText(values.partitionScheme),
        espIdfVersion: toNullableText(values.espIdfVersion),
        espMatterVersion: toNullableText(values.espMatterVersion),
      }),
    onSuccess: onUpdated,
  });

  const flashSize = useWatch({ control: form.control, name: 'flashSize' });

  if (!revision) return null;

  return (
    <Dialog open={revision !== null} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Edit {revision.productCode} {revision.code}</DialogTitle>
          <DialogDescription>
            The product and revision code are permanent. Activate or deactivate the revision from the list.
          </DialogDescription>
        </DialogHeader>

        <form id="edit-revision-form" className="space-y-4" onSubmit={form.handleSubmit(values => updateMutation.mutate(values))} noValidate>
          {updateMutation.isError ? (
            <Alert variant="destructive">
              <AlertTitle>Could not save</AlertTitle>
              <AlertDescription>{errorMessage(updateMutation.error)}</AlertDescription>
            </Alert>
          ) : null}

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="edit-revision-code">Revision code</Label>
              <Input id="edit-revision-code" className="font-mono" value={revision.code} readOnly disabled />
            </div>
            <div className="space-y-2">
              <Label htmlFor="edit-revision-name">Name</Label>
              <Input id="edit-revision-name" placeholder="Not set" {...form.register('name')} />
              {form.formState.errors.name ? <p className="text-sm text-destructive">{form.formState.errors.name.message}</p> : null}
            </div>

            <div className="space-y-2">
              <Label htmlFor="edit-revision-chip">Chip</Label>
              <Input id="edit-revision-chip" className="font-mono" {...form.register('chip')} />
              {form.formState.errors.chip ? <p className="text-sm text-destructive">{form.formState.errors.chip.message}</p> : null}
            </div>

            <div className="space-y-2">
              <Label htmlFor="edit-revision-flash">Flash size (bytes)</Label>
              <Input id="edit-revision-flash" inputMode="numeric" placeholder="Not set" {...form.register('flashSize')} />
              <p className="text-xs text-muted-foreground">
                {flashSize === '' ? 'Cleared. Leave empty to keep the flash size unset.' : `${flashSize} bytes is ${formatBytes(Number(flashSize))}.`}
              </p>
              {form.formState.errors.flashSize ? <p className="text-sm text-destructive">{form.formState.errors.flashSize.message}</p> : null}
            </div>

            <div className="space-y-2">
              <Label htmlFor="edit-revision-partition">Partition scheme</Label>
              <Input id="edit-revision-partition" className="font-mono" placeholder="Not set" {...form.register('partitionScheme')} />
              {form.formState.errors.partitionScheme ? <p className="text-sm text-destructive">{form.formState.errors.partitionScheme.message}</p> : null}
            </div>

            <div className="space-y-2">
              <Label htmlFor="edit-revision-idf">ESP-IDF version</Label>
              <Input id="edit-revision-idf" className="font-mono" placeholder="Not set" {...form.register('espIdfVersion')} />
              {form.formState.errors.espIdfVersion ? <p className="text-sm text-destructive">{form.formState.errors.espIdfVersion.message}</p> : null}
            </div>

            <div className="space-y-2">
              <Label htmlFor="edit-revision-matter">ESP-Matter version</Label>
              <Input id="edit-revision-matter" className="font-mono" placeholder="Not set" {...form.register('espMatterVersion')} />
              {form.formState.errors.espMatterVersion ? <p className="text-sm text-destructive">{form.formState.errors.espMatterVersion.message}</p> : null}
            </div>
          </div>
        </form>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={updateMutation.isPending}>
            Cancel
          </Button>
          <Button type="submit" form="edit-revision-form" disabled={updateMutation.isPending}>
            {updateMutation.isPending ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : null}
            Save changes
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
