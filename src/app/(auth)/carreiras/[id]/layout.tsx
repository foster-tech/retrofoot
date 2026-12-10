import { Suspense, type ReactNode } from "react";

import { CareerShell } from "@/features/careers/components/career-shell";
import styles from "@/features/careers/components/career-shell.module.css";
import { getCurrentCareer } from "@/features/careers/current-career";

type Props = { children: ReactNode; params: Promise<{ id: string }> };

async function CareerFrame({ children, params }: Props) {
  const { id } = await params;
  const career = await getCurrentCareer(id);
  return <CareerShell career={career}>{children}</CareerShell>;
}

export default function CareerLayout(props: Props) {
  return <Suspense fallback={<p className={styles.loading} role="status">Carregando carreira…</p>}><CareerFrame {...props} /></Suspense>;
}
