import { useLocation, useNavigate } from 'react-router-dom';

/** Go back in history when there is an entry to go back to, else navigate to the fallback. */
export function useBack(fallback: string): () => void {
  const navigate = useNavigate();
  const location = useLocation();
  return () => {
    if (location.key !== 'default') navigate(-1);
    else navigate(fallback);
  };
}
