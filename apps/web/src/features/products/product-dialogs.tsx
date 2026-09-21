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
import { Textarea } from '@/components/ui/textarea';
import { api } from '@/lib/api';
import { errorMessage } from '@/lib/errors';
import { optionalIntegerField, optionalTextField, toNullableNumber, toNullableText, toOptionalNumber, toOptionalText } from '@/lib/forms';
import type { ProductRecord } from '@/types/api';

/**
 * Product create/edit dialogs.
 *
 * A product is a device family, not a physical unit, so the two things that make it addressable — `code`
 * and `slug` — are set once at creation and shown read-only afterwards. Everything the code is later used
 * for (device IDs, firmware folders) depends on it staying stable, so the dialog explains the format
 * instead of letting a rename quietly break those references.
 */

const createProductSchema = z.object({
  code: z
    .string()
    .trim()
    .regex(/^[A-Za-z][A-Za-z0-9]{1,7}$/, 'Use 2–8 characters: a letter followed by letters or digits'),
  name: z.string().trim().min(1, 'Name is required').max(120, 'Name must be at most 120 characters'),
  description: optionalTextField('Description', 2000),
  matterVendorId: optionalIntegerField('Matter vendor id', 1, 65535),
});

const editProductSchema = z.object({
  name: z.string().trim().min(1, 'Name is required').max(120, 'Name must be at most 120 characters'),
  description: optionalTextField('Description', 2000),
  matterVendorId: optionalIntegerField('Matter vendor id', 1, 65535),
});

type CreateProductValues = z.infer<typeof createProductSchema>;
type EditProductValues = z.infer<typeof editProductSchema>;

export function CreateProductDialog({ open, onOpenChange, onCreated }: { open: boolean; onOpenChange: (open: boolean) => void; onCreated: () => void }) {
  const form = useForm<CreateProductValues>({
    resolver: zodResolver(createProductSchema),
    defaultValues: { code: '', name: '', description: '', matterVendorId: '' },
  });

  const createMutation = useMutation({
    mutationFn: (values: CreateProductValues) =>
      api.products.create({
        code: values.code,
        name: values.name,
        description: toOptionalText(values.description),
        matterVendorId: toOptionalNumber(values.matterVendorId),
      }),
    onSuccess: () => {
      form.reset();
      onCreated();
    },
  });

  const code = useWatch({ control: form.control, name: 'code' }).trim().toUpperCase();

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>New product</DialogTitle>
          <DialogDescription>Describe the device family. Individual devices are registered against a product later.</DialogDescription>
        </DialogHeader>

        <form id="create-product-form" className="space-y-4" onSubmit={form.handleSubmit(values => createMutation.mutate(values))} noValidate>
          {createMutation.isError ? (
            <Alert variant="destructive">
              <AlertTitle>Could not create the product</AlertTitle>
              <AlertDescription>{errorMessage(createMutation.error)}</AlertDescription>
            </Alert>
          ) : null}

          <div className="space-y-2">
            <Label htmlFor="new-product-code">Product code</Label>
            <Input id="new-product-code" className="font-mono uppercase" autoComplete="off" placeholder="AURS" {...form.register('code')} />
            <p className="text-xs text-muted-foreground">
              Short, uppercase and permanent. Device identifiers will be built from it, for example <span className="font-mono">{code || 'CODE'}-000001</span>.
            </p>
            {form.formState.errors.code ? <p className="text-sm text-destructive">{form.formState.errors.code.message}</p> : null}
          </div>

          <div className="space-y-2">
            <Label htmlFor="new-product-name">Name</Label>
            <Input id="new-product-name" placeholder="Aura Sensor" {...form.register('name')} />
            {form.formState.errors.name ? <p className="text-sm text-destructive">{form.formState.errors.name.message}</p> : null}
          </div>

          <div className="space-y-2">
            <Label htmlFor="new-product-description">Description</Label>
            <Textarea id="new-product-description" rows={2} {...form.register('description')} />
            {form.formState.errors.description ? <p className="text-sm text-destructive">{form.formState.errors.description.message}</p> : null}
          </div>

          <div className="space-y-2">
            <Label htmlFor="new-product-vendor-id">Matter vendor id</Label>
            <Input id="new-product-vendor-id" inputMode="numeric" autoComplete="off" placeholder="Optional" {...form.register('matterVendorId')} />
            <p className="text-xs text-muted-foreground">Optional. The vendor id assigned by the Connectivity Standards Alliance.</p>
            {form.formState.errors.matterVendorId ? <p className="text-sm text-destructive">{form.formState.errors.matterVendorId.message}</p> : null}
          </div>
        </form>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={createMutation.isPending}>
            Cancel
          </Button>
          <Button type="submit" form="create-product-form" disabled={createMutation.isPending}>
            {createMutation.isPending ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : null}
            Create product
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function EditProductDialog({
  product,
  onOpenChange,
  onUpdated,
}: {
  product: ProductRecord | null;
  onOpenChange: (open: boolean) => void;
  onUpdated: () => void;
}) {
  // `values` keeps the fields in step with the record without a synchronising effect, so the dialog can
  // be mounted once per selected product and still open with that product's data.
  const form = useForm<EditProductValues>({
    resolver: zodResolver(editProductSchema),
    defaultValues: { name: '', description: '', matterVendorId: '' },
    values: product
      ? {
          name: product.name,
          description: product.description ?? '',
          matterVendorId: product.matterVendorId === null ? '' : String(product.matterVendorId),
        }
      : undefined,
  });

  const updateMutation = useMutation({
    mutationFn: (values: EditProductValues) =>
      api.products.update(product!.id, {
        name: values.name,
        // `null` clears the value on the server; an empty string would be rejected as a non-integer.
        description: toNullableText(values.description),
        matterVendorId: toNullableNumber(values.matterVendorId),
      }),
    onSuccess: onUpdated,
  });

  if (!product) return null;

  return (
    <Dialog open={product !== null} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Edit {product.name}</DialogTitle>
          <DialogDescription>
            The product code and slug are permanent. Activate or deactivate the product from the list — device records will keep resolving either way.
          </DialogDescription>
        </DialogHeader>

        <form id="edit-product-form" className="space-y-4" onSubmit={form.handleSubmit(values => updateMutation.mutate(values))} noValidate>
          {updateMutation.isError ? (
            <Alert variant="destructive">
              <AlertTitle>Could not save</AlertTitle>
              <AlertDescription>{errorMessage(updateMutation.error)}</AlertDescription>
            </Alert>
          ) : null}

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="edit-product-code">Code</Label>
              <Input id="edit-product-code" className="font-mono" value={product.code} readOnly disabled />
            </div>
            <div className="space-y-2">
              <Label htmlFor="edit-product-slug">Slug</Label>
              <Input id="edit-product-slug" className="font-mono" value={product.slug} readOnly disabled />
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="edit-product-name">Name</Label>
            <Input id="edit-product-name" {...form.register('name')} />
            {form.formState.errors.name ? <p className="text-sm text-destructive">{form.formState.errors.name.message}</p> : null}
          </div>

          <div className="space-y-2">
            <Label htmlFor="edit-product-description">Description</Label>
            <Textarea id="edit-product-description" rows={2} {...form.register('description')} />
            {form.formState.errors.description ? <p className="text-sm text-destructive">{form.formState.errors.description.message}</p> : null}
          </div>

          <div className="space-y-2">
            <Label htmlFor="edit-product-vendor-id">Matter vendor id</Label>
            <Input id="edit-product-vendor-id" inputMode="numeric" placeholder="Not set" {...form.register('matterVendorId')} />
            <p className="text-xs text-muted-foreground">Clear the field to remove the vendor id.</p>
            {form.formState.errors.matterVendorId ? <p className="text-sm text-destructive">{form.formState.errors.matterVendorId.message}</p> : null}
          </div>
        </form>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={updateMutation.isPending}>
            Cancel
          </Button>
          <Button type="submit" form="edit-product-form" disabled={updateMutation.isPending}>
            {updateMutation.isPending ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : null}
            Save changes
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
