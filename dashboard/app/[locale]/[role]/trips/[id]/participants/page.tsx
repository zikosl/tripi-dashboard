import { notFound } from 'next/navigation';
import { DashboardShell } from '../../../../../../components/dashboard-shell';
import { TripParticipants } from '../../../../../../components/trip-participants';

export default async function TripParticipantsPage({
  params,
}: {
  params: Promise<{ locale: string; role: string; id: string }>;
}) {
  const { locale, role, id } = await params;
  if (
    (locale !== 'ar' && locale !== 'en') ||
    (role !== 'admin' && role !== 'organizer')
  ) {
    notFound();
  }
  return (
    <DashboardShell locale={locale} role={role}>
      <TripParticipants locale={locale} role={role} tripId={id} />
    </DashboardShell>
  );
}
