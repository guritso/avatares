import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';

type Draft = { image: string; size: number };
type DraftState = {
  draft: Draft | null;
  setDraft: (draft: Draft | null) => void;
};
const DraftContext = createContext<DraftState | null>(null);
const key = 'avatares:pending-print';

// Local sign-in never needs disk storage. Only an OAuth round trip leaves the SPA.
export function keepForGoogle(draft: Draft | null) {
  if (!draft) return;
  sessionStorage.setItem(
    key,
    JSON.stringify({ ...draft, expires: Date.now() + 10 * 60 * 1000 })
  );
}

// Read only after mounting so a second render cannot consume the saved image.
function restore(): Draft | null {
  try {
    const saved = sessionStorage.getItem(key);
    if (!saved) return null;
    sessionStorage.removeItem(key);
    const { expires, image, size } = JSON.parse(saved);
    if (
      typeof expires === 'number' &&
      expires > Date.now() &&
      typeof image === 'string' &&
      image.length < 2 * 1024 * 1024 &&
      image.startsWith('data:image/png;base64,iVBORw0KGgo') &&
      [128, 256, 512].includes(size)
    ) {
      atob(image.split(',')[1]);
      return { image, size };
    }
  } catch {
    /* Storage is optional. */
  }
  return null;
}

export function DraftProvider({ children }: { children: ReactNode }) {
  const [draft, setDraft] = useState<Draft | null>(null);
  useEffect(() => {
    const saved = restore();
    if (saved) setDraft(saved);
  }, []);
  return (
    <DraftContext.Provider value={{ draft, setDraft }}>
      {children}
    </DraftContext.Provider>
  );
}

export function printFile({ image }: Draft) {
  const bytes = Uint8Array.from(atob(image.split(',')[1]), (c) =>
    c.charCodeAt(0)
  );
  return new File([bytes], 'print.png', { type: 'image/png' });
}

export function useDraft() {
  const value = useContext(DraftContext);
  if (!value) throw new Error('Missing draft provider');
  return value;
}
