import { AgencyRegisterForm } from '../../../components/agency-register-form';

export default async function Register({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  return <AgencyRegisterForm locale={locale === 'ar' ? 'ar' : 'en'} />;
}
