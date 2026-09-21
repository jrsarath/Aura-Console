import { RouterProvider } from 'react-router-dom';
import { AppProviders } from '@/components/providers/app-providers';
import { createAppRouter } from '@/routes/router';

/**
 * Application root.
 *
 * The router is created once at module scope. Tests build their own router from the exported
 * `routeTable` with an in-memory history instead of importing this component, so they never depend on
 * the browser URL.
 */
const router = createAppRouter();

export default function App() {
  return (
    <AppProviders>
      <RouterProvider router={router} />
    </AppProviders>
  );
}
