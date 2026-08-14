import { notFound } from 'next/navigation';
import { DashboardShell } from '../../../../../components/dashboard-shell';
import { TripWizard } from '../../../../../components/trip-wizard';

export default async function NewTripPage({ params }: { params: Promise<{ locale: string; role: string }> }) {
  const { locale, role } = await params;
  if (!['ar','en'].includes(locale) || !['admin','organizer'].includes(role)) notFound();
  return <DashboardShell locale={locale} role={role as 'admin'|'organizer'}><TripWizard locale={locale} role={role as 'admin'|'organizer'}/></DashboardShell>;
}
