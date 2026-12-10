"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import styles from "./career-shell.module.css";

const items = [
  { path: "", label: "Visão geral", icon: "▤" },
  { path: "/partidas", label: "Partidas", icon: "◉" },
  { path: "/elenco", label: "Elenco", icon: "▦" },
  { path: "/competicoes", label: "Competições", icon: "≡" },
  { path: "/gestao", label: "Gestão do clube", icon: "▰" },
] as const;

export function CareerNavigation({ gameId }: { gameId: string }) {
  const current = usePathname();
  const root = `/carreiras/${gameId}`;
  return (
    <nav className={styles.navigation} aria-label="Navegação da carreira">
      {items.map(({ path, label, icon }) => {
        const href = `${root}${path}`;
        return <Link key={path} href={href} aria-current={current === href ? "page" : undefined}>
          <span className={styles.navIcon} aria-hidden="true">{icon}</span>{label}
        </Link>;
      })}
    </nav>
  );
}
