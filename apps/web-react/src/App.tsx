import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { Toaster } from 'sonner';
import { RootGate } from '@/app/RootGate';
import { ScrollManager } from '@/app/ScrollManager';
import { ConfirmProvider } from '@/components/ui/Confirm';
import { PetTagPage } from '@/features/pets/PetTagPage';
import { t } from '@/i18n';

export default function App() {
  return (
    <BrowserRouter basename={import.meta.env.BASE_URL}>
      <ScrollManager />
      <ConfirmProvider>
        <Routes>
          {/* Public pet-tag QR route: no login required. */}
          <Route path="/t/:petId" element={<PetTagPage />} />
          <Route path="/*" element={<RootGate />} />
        </Routes>
      </ConfirmProvider>
      <Toaster
        richColors
        position="top-center"
        closeButton
        toastOptions={{ closeButtonAriaLabel: t('common.close') }}
      />
    </BrowserRouter>
  );
}
