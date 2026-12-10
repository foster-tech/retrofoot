import { CareerDashboard } from "@/features/careers/components/career-dashboard";
import { getCurrentCareer } from "@/features/careers/current-career";
import { readCareerDashboard } from "@/features/careers/dashboard";
import { getDatabaseClient } from "@/infrastructure/database/client";

export default async function DashboardPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const career = await getCurrentCareer(id);
  const dashboard = await readCareerDashboard(getDatabaseClient(), career);
  return <CareerDashboard career={career} dashboard={dashboard} />;
}
