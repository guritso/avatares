import { AccountForm } from '../components/AccountForm';
export function meta() {
  return [{ title: 'Create account | Avatares' }];
}
export default function Register() {
  return <AccountForm signup />;
}
