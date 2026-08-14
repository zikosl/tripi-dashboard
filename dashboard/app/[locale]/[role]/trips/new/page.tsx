import { notFound, redirect } from 'next/navigation';

export default async function NewTripPage({ params }: { params: Promise<{ locale: string; role: string }> }) {
  const { locale, role } = await params;
  if (!['ar','en'].includes(locale) || !['admin','organizer'].includes(role)) notFound();
  redirect(`/${locale}/${role}/trips`);
}
