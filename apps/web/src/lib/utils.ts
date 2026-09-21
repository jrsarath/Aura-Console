import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

/**
 * Merges class lists so that later utilities win over earlier ones without specificity fights —
 * the mechanism every shadcn primitive relies on for its `className` prop to behave predictably.
 */
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
