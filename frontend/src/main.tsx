import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import {App} from './App';
import {ErrorBoundary} from './components/ErrorBoundary';
import {AuthProvider} from './context/AuthContext';
import {CartProvider} from './context/CartContext';
import {DialogProvider} from './context/DialogContext';
import {ToastProvider} from './context/ToastContext';
import './index.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <ToastProvider>
        <DialogProvider>
          <AuthProvider>
            <CartProvider>
              <App />
            </CartProvider>
          </AuthProvider>
        </DialogProvider>
      </ToastProvider>
    </ErrorBoundary>
  </StrictMode>,
);
