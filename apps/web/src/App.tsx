import { RouterProvider } from '@tanstack/react-router';
import { ThemeProvider } from '@/lib/theme';
import { appRouter, type createAppRouter } from '@/router';

export function App({ router = appRouter }: { router?: ReturnType<typeof createAppRouter> }) {
  return (
    <ThemeProvider>
      <RouterProvider router={router} />
    </ThemeProvider>
  );
}
