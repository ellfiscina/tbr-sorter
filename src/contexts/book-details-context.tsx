'use client';

import { createContext, ReactNode, useCallback, useContext, useState } from 'react';

interface BookDetailsContextType {
  selectedBookId: string | null;
  openDetails: (id: string) => void;
  closeDetails: () => void;
}

const BookDetailsContext = createContext<BookDetailsContextType | undefined>(undefined);

export const useBookDetails = () => {
  const context = useContext(BookDetailsContext);
  if (!context) {
    throw new Error('useBookDetails must be used within BookDetailsProvider');
  }
  return context;
};

const BookDetailsProvider = ({ children }: { children: ReactNode }) => {
  // Keep the id, not the book, so the modal always shows the latest server data.
  const [selectedBookId, setSelectedBookId] = useState<string | null>(null);

  const openDetails = useCallback((id: string) => setSelectedBookId(id), []);
  const closeDetails = useCallback(() => setSelectedBookId(null), []);

  return (
    <BookDetailsContext.Provider value={{ selectedBookId, openDetails, closeDetails }}>
      {children}
    </BookDetailsContext.Provider>
  );
};

export default BookDetailsProvider;
