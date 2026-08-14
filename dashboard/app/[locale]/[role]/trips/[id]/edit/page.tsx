import { notFound } from 'next/navigation';
import { DashboardShell } from '../../../../../../components/dashboard-shell';
import { TripWizard } from '../../../../../../components/trip-wizard';

export default async function EditTripPage({ params }: { params: Promise<{ locale: string; role: string; id: string }> }) {
  const { locale, role, id } = await params;
  if (!['ar', 'en'].includes(locale) || !['admin', 'organizer'].includes(role)) notFound();
  return <DashboardShell locale={locale} role={role as 'admin' | 'organizer'}><TripWizard locale={locale} role={role as 'admin' | 'organizer'} tripId={id} /></DashboardShell>;
}
