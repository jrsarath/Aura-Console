import { RouterProvider } from '@tanstack/react-router';
import { appRouter, type createAppRouter } from '@/app/router';
import { ThemeProvider } from '@/theme/ThemeProvider';

export function App({ router = appRouter }: { router?: ReturnType<typeof createAppRouter> }) {
  return (
    <ThemeProvider>
      <RouterProvider router={router} />
    </ThemeProvider>
  );
}
