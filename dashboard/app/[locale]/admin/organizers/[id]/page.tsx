import { notFound } from 'next/navigation';
import { DashboardShell } from '../../../../../components/dashboard-shell';
import { OrganizerWorkspace } from '../../../../../components/organizer-workspace';

export default async function OrganizerPage({
  params,
}: {
  params: Promise<{ locale: string; id: string }>;
}) {
  const { locale, id } = await params;
  if (!['ar', 'en'].includes(locale)) notFound();
  return (
    <DashboardShell locale={locale} role="admin">
      <OrganizerWorkspace organizerId={id} locale={locale} />
    </DashboardShell>
  );
}
