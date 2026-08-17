import { DashboardOverview } from '../../../components/dashboard-overview';
import { DashboardShell } from '../../../components/dashboard-shell';
import { PageHeader } from '../../../components/ui/dashboard-ui';
export default async function Admin({params}:{params:Promise<{locale:string}>}){const {locale}=await params,ar=locale==='ar';return <DashboardShell locale={locale} role="admin"><PageHeader eyebrow={ar?'مساحة الإدارة':'Admin workspace'} title={ar?'لوحة إدارة تريبي':'Tripi Admin'} description={ar?'إدارة المنصة ومراقبة النشاط':'Platform operations and moderation'}/><DashboardOverview locale={locale} role="admin"/></DashboardShell>}
