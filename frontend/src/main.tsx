import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import {App} from './App';
import {AuthProvider} from './context/AuthContext';
import {DialogProvider} from './context/DialogContext';
import {ToastProvider} from './context/ToastContext';
import './index.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ToastProvider>
      <DialogProvider>
        <AuthProvider>
          <App />
        </AuthProvider>
      </DialogProvider>
    </ToastProvider>
  </StrictMode>,
);
