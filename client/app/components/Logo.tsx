import { Link } from 'react-router';

export function Logo() {
  return (
    <Link to="/" className="brand">
      <img src="/favicon.svg" alt="" width="40" height="40" />
      Avatares
    </Link>
  );
}
