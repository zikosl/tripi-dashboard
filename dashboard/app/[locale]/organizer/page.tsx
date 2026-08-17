import { DashboardOverview } from '../../../components/dashboard-overview';
import { DashboardShell } from '../../../components/dashboard-shell';
import { PageHeader, StatusBadge } from '../../../components/ui/dashboard-ui';
export default async function Organizer({params}:{params:Promise<{locale:string}>}){const {locale}=await params,ar=locale==='ar';return <DashboardShell locale={locale} role="organizer"><PageHeader eyebrow={ar?'مساحة المنظم':'Organizer workspace'} title={ar?'مرحبًا بك في تريبي':'Welcome to Tripi'} description={ar?'إدارة رحلاتك وحجوزاتك':'Manage your trips and bookings'} action={<StatusBadge value="active" label={ar?'منظم':'Organizer'}/>}/><DashboardOverview locale={locale} role="organizer"/></DashboardShell>}
