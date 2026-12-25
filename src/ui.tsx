import { ArrowLeft } from "lucide-react";
import type { ReactNode } from "react";
import { Link } from "wouter";
import type { Problem } from "./shared/problems.ts";

export const BRAND = { first: "Blueprint", second: "Arena" };

export const Corners = () => <span className="corners" aria-hidden="true"><i /><i /><i /><i /></span>;

export function Brand() {
  return (
    <Link href="/" className="brand" aria-label={`${BRAND.first} ${BRAND.second} home`}>
      <img src="/favicon.svg" alt="" width={36} height={36} />
      <span><b>{BRAND.first}</b><small>{BRAND.second}</small></span>
    </Link>
  );
}

export function Header(props: { width?: number; back?: string; eyebrow?: string; title?: string; badge?: string; children?: ReactNode }) {
  return (
    <div className="header-wrap">
      <header className={props.title ? "glass titled" : "glass"} style={{ maxWidth: props.width ?? 1080 }}>
        <div className="header-left">
          {props.back && <Link href={props.back} className="icon-btn" aria-label="Back"><ArrowLeft size={16} /></Link>}
          <Brand />
          {props.title && <div className="header-title"><small>{props.eyebrow}</small><strong>{props.title}</strong></div>}
          {props.badge && <span className="badge">{props.badge}</span>}
        </div>
        <div className="header-actions">{props.children}</div>
      </header>
    </div>
  );
}

export const Difficulty = ({ level }: { level: Problem["difficulty"] }) => <span className={`difficulty ${level}`}>{level}</span>;
export const Tags = ({ tags }: { tags: string[] }) => <span className="tags">{tags.map((t) => <span key={t}>{t}</span>)}</span>;
export const number = (id: number) => `#${String(id).padStart(3, "0")}`;
