import { redirect } from 'next/navigation';

export default function StoreHomePage() {
  redirect('/store/orders');
}
