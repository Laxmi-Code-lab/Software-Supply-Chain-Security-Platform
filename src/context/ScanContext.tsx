/**
 * ScanContext — persists the last completed scanId across page navigation.
 * UploadProject sets it after a successful scan; all other pages read it.
 */
import React, { createContext, useContext, useState } from 'react';

interface ScanContextValue {
  scanId: string | null;
  setScanId: (id: string | null) => void;
}

const ScanContext = createContext<ScanContextValue>({ scanId: null, setScanId: () => {} });

export const ScanProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [scanId, setScanIdState] = useState<string | null>(
    () => localStorage.getItem('lastScanId')
  );

  const setScanId = (id: string | null) => {
    setScanIdState(id);
    if (id) localStorage.setItem('lastScanId', id);
    else localStorage.removeItem('lastScanId');
  };

  return (
    <ScanContext.Provider value={{ scanId, setScanId }}>
      {children}
    </ScanContext.Provider>
  );
};

export const useScan = () => useContext(ScanContext);
