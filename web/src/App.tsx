import { Navigate, Route, Routes } from 'react-router';
import { AppLayout } from './components/layout/AppLayout';
import { RecipesPage } from './features/recipes/RecipesPage';
import { BeansPage } from './features/beans/BeansPage';

export function App() {
  return (
    <Routes>
      <Route element={<AppLayout />}>
        <Route index element={<RecipesPage />} />
        <Route path="beans" element={<BeansPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}
